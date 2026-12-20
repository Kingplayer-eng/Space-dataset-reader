import { useRef, useState } from "react";
import {
  FileText, Image as ImageIcon, Table2, Type, Loader2,
  Lightbulb, MessageCircle, WifiOff, Sparkles, HelpCircle, Lock, Satellite,
} from "lucide-react";
import { parseCSV, extractPdfText, extractImageText, splitLinesToTable } from "@/lib/ingest";
import { analyze } from "@/lib/analyze";
import type { Dataset } from "@/lib/types";

interface Props {
  onLoaded: (d: Dataset) => void;
  offline: boolean;
}

export default function UploadZone({ onLoaded, offline }: Props) {
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [pct, setPct] = useState(0);
  const [error, setError] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [pasted, setPasted] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setBusy(true);
    setError("");
    setPct(0);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      let source: Dataset["source"];
      let text = "";
      let table = null;

      if (ext === "pdf" || file.type === "application/pdf") {
        source = "pdf";
        text = await extractPdfText(file, (s, p) => {
          setStage(s);
          setPct(p);
        });
      } else if (file.type.startsWith("image/")) {
        source = "image";
        setStage("Reading the picture, letter by letter");
        setPct(5);
        text = await extractImageText(file, (s, p) => {
          setStage(s);
          setPct(p);
        });
        if (!text.trim()) throw new Error("I couldn't make out any writing in that picture. Try a sharper, well-lit photo of printed text.");
      } else if (ext === "csv" || ext === "tsv" || file.type === "text/csv") {
        source = "csv";
        text = await file.text();
      } else if (file.type.startsWith("text/") || ext === "txt" || ext === "md" || ext === "json") {
        source = "text";
        text = await file.text();
      } else {
        throw new Error("I can read PDFs, pictures, CSV files and plain text — but not that kind of file. Try one of those instead.");
      }

      setStage("Figuring out what it all means");
      setPct(90);

      if (source === "csv" || source === "text") {
        try {
          table = parseCSV(text);
        } catch {
          table = splitLinesToTable(text);
        }
        if (table && table.rows.length === 0) table = null;
      } else {
        table = splitLinesToTable(text);
      }

      if (!text.trim() && !table) {
        throw new Error("I couldn't find any readable words in that file. It might be empty, or a type I can't read yet.");
      }

      const dataset = {
        ...analyze(file.name.replace(/\.[^.]+$/, ""), source, table, text),
        id: crypto.randomUUID(),
        createdAt: Date.now(),
      };
      onLoaded(dataset);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong while reading that file. Try a different one.");
    } finally {
      setBusy(false);
      setStage("");
      setPct(0);
    }
  }

  function handlePaste() {
    if (!pasted.trim()) return;
    setBusy(true);
    setError("");
    try {
      let table = null;
      try {
        table = parseCSV(pasted);
      } catch {
        table = splitLinesToTable(pasted);
      }
      if (table && table.rows.length === 0) table = null;
      const dataset = {
        ...analyze("My pasted notes", "text", table, pasted),
        id: crypto.randomUUID(),
        createdAt: Date.now(),
      };
      onLoaded(dataset);
    } catch (e) {
      setError(e instanceof Error ? e.message : "I couldn't read the pasted text. Try reformatting it.");
    } finally {
      setBusy(false);
    }
  }

  const cards = [
    { icon: FileText, label: "A report or paper", hint: "PDF files work great" },
    { icon: ImageIcon, label: "A photo", hint: "Take a picture of a table or chart" },
    { icon: Table2, label: "A spreadsheet", hint: "CSV files from any app" },
    { icon: Type, label: "Plain writing", hint: "Notes, articles, transcripts" },
  ];

  return (
    <div className="max-w-3xl w-full mx-auto px-4 py-10">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/30 text-teal-200 text-xs font-medium mb-4 backdrop-blur">
          {offline ? <WifiOff className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
          {offline ? "No internet? No problem — everything still works" : "Your file never leaves your device"}
        </div>
        <h1 className="text-4xl font-bold text-white tracking-tight mb-3">
          Make any file make sense
        </h1>
        <p className="text-lg text-slate-300 leading-relaxed max-w-xl mx-auto">
          Got a report, a photo of a chart, or a spreadsheet you don't understand? Drop it in below.
          You'll get simple pictures and a plain-English summary of what it all means — no
          experience needed.
        </p>
      </div>

      <button
        onClick={() => setShowHelp((s) => !s)}
        className="mx-auto mb-4 flex items-center gap-1.5 text-xs text-slate-300 hover:text-teal-300"
      >
        <HelpCircle className="w-3.5 h-3.5" />
        {showHelp ? "Hide" : "New here? See how it works in 3 steps"}
      </button>
      {showHelp && (
        <div className="mb-6 bg-white/10 backdrop-blur-md border border-white/15 rounded-xl p-5 text-sm text-slate-200 grid sm:grid-cols-3 gap-4">
          <div>
            <p className="font-semibold text-teal-300 mb-1">1. Give me a file</p>
            <p className="text-slate-300 leading-relaxed">Any report, photo, spreadsheet or text. Just drag it into the box below.</p>
          </div>
          <div>
            <p className="font-semibold text-teal-300 mb-1">2. I read it for you</p>
            <p className="text-slate-300 leading-relaxed">Your device does all the work — the file is never sent anywhere.</p>
          </div>
          <div>
            <p className="font-semibold text-teal-300 mb-1">3. You get the story</p>
            <p className="text-slate-300 leading-relaxed">Simple charts, a friendly summary, and you can ask questions about it too.</p>
          </div>
        </div>
      )}

      <div
        onClick={() => !busy && fileRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) handleFile(f);
        }}
        className={`relative overflow-hidden border-2 border-dashed rounded-2xl text-center cursor-pointer transition-colors ${
          busy
            ? "border-teal-400/80 bg-teal-500/10 cursor-wait"
            : "border-white/25 hover:border-teal-400/70 bg-white/5 hover:bg-white/10 backdrop-blur-md"
        }`}
      >
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".pdf,.csv,.tsv,.txt,.md,.json,image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />
        {!busy && (
          <div className="absolute inset-0 pointer-events-none">
            <img
              src="https://images.pexels.com/photos/586056/pexels-photo-586056.jpeg?auto=compress&cs=tinysrgb&w=1600"
              alt="Satellite gliding over Earth"
              className="w-full h-full object-cover opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/20" />
          </div>
        )}
        {busy ? (
          <div className="relative space-y-3 py-16">
            <Loader2 className="w-10 h-10 text-teal-300 animate-spin mx-auto" />
            <p className="text-sm font-medium text-white">{stage || "Working on it…"}</p>
            <div className="w-56 h-1.5 bg-white/20 rounded-full overflow-hidden mx-auto">
              <div
                className="h-full bg-teal-400 transition-all duration-300 rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-xs text-slate-300">Big files can take a minute — hang tight</p>
          </div>
        ) : (
          <div className="relative space-y-2 py-16 px-4">
            <Satellite className="w-10 h-10 text-teal-300 mx-auto" />
            <p className="font-medium text-white">Click to pick a file, or drag one here</p>
            <p className="text-xs text-slate-300">PDF · photo · spreadsheet · text</p>
            <p className="text-xs text-teal-200 inline-flex items-center gap-1 justify-center">
              <Lock className="w-3 h-3" /> Private — your file is read on this device only and never uploaded
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 text-sm text-red-300 bg-red-500/15 border border-red-400/30 rounded-lg px-4 py-3 backdrop-blur">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
        {cards.map((c) => (
          <div key={c.label} className="bg-white/10 backdrop-blur-md rounded-xl border border-white/15 p-3 text-center">
            <c.icon className="w-5 h-5 text-teal-300 mx-auto mb-1.5" />
            <p className="text-xs font-medium text-white">{c.label}</p>
            <p className="text-[10px] text-slate-300 mt-0.5 leading-tight">{c.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 text-center">
        <button
          onClick={() => setShowPaste((s) => !s)}
          className="text-sm text-teal-300 hover:text-teal-200 font-medium"
        >
          {showPaste ? "Never mind, hide the typing box" : "Or just type or paste something instead"}
        </button>
      </div>

      {showPaste && (
        <div className="mt-3 bg-white/10 backdrop-blur-md rounded-xl border border-white/15 p-4 space-y-3">
          <p className="text-xs text-slate-300">
            Paste anything — a list of facts, notes from a meeting, or a small table. For a table,
            keep it looking like this:
          </p>
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder={"Region, Sales\nNorth, 1200\nSouth, 950\nEast, 1400"}
            className="w-full h-32 text-sm bg-slate-950/40 border border-white/20 text-slate-100 placeholder:text-slate-500 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-teal-400 resize-none font-mono"
          />
          <button
            onClick={handlePaste}
            disabled={!pasted.trim() || busy}
            className="px-4 py-2 bg-teal-500 text-white text-sm font-medium rounded-lg hover:bg-teal-400 disabled:opacity-40 transition-colors"
          >
            Explain this to me
          </button>
        </div>
      )}

      <div className="mt-10 grid sm:grid-cols-3 gap-4 text-sm">
        {[
          { icon: Lightbulb, title: "Understand it", body: "A plain-English summary of what your file says — no jargon, ever." },
          { icon: Table2, title: "See it", body: "Easy-to-read bar and pie charts, so the numbers finally click." },
          { icon: MessageCircle, title: "Ask about it", body: "Type any question and get an answer based only on your own file." },
        ].map((f) => (
          <div key={f.title} className="flex gap-3">
            <f.icon className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-white">{f.title}</p>
              <p className="text-slate-300 text-xs mt-0.5 leading-relaxed">{f.body}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
