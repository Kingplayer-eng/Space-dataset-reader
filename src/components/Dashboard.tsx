import { useState } from "react";
import {
  TrendingUp, PieChart as PieIcon, BarChart3, Lightbulb, Search, Send,
  ArrowLeft, Trash2, Download, WifiOff, Info,
} from "lucide-react";
import { BarChart, PieChart, Histogram, CHART_PALETTE } from "./Charts";
import { answerQuestion, suggestQuestions } from "@/lib/qa";
import { fmtShort } from "@/lib/analyze";
import type { ChatMessage, Dataset } from "@/lib/types";

interface Props {
  dataset: Dataset;
  onBack: () => void;
  onDelete: (id: string) => void;
  offline: boolean;
}

export default function Dashboard({ dataset, onBack, onDelete, offline }: Props) {
  const [tab, setTab] = useState<"insights" | "charts" | "data" | "ask">("insights");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");

  const table = dataset.table;
  const suggestions = suggestQuestions(dataset);

  function ask(q: string) {
    if (!q.trim()) return;
    const answer = answerQuestion(q, dataset);
    setMessages((m) => [...m, { role: "user", text: q }, { role: "assistant", text: answer }]);
    setInput("");
  }

  function exportCsv() {
    if (!table) return;
    const header = table.columns.map((c) => c.name).join(",");
    const lines = table.rows.map((r) => table.columns.map((c) => r[c.name]).join(","));
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${dataset.name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tabs = [
    { id: "insights" as const, label: "What it means", icon: Lightbulb },
    { id: "charts" as const, label: "Pictures", icon: PieIcon },
    { id: "data" as const, label: "The raw numbers", icon: BarChart3 },
    { id: "ask" as const, label: "Ask a question", icon: Search },
  ];

  return (
    <div className="max-w-5xl w-full mx-auto px-4 py-8">
      <div className="bg-white/95 backdrop-blur-xl rounded-2xl border border-white/40 shadow-2xl shadow-black/20 p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 mb-1"
          >
            <ArrowLeft className="w-4 h-4" /> Load something else
          </button>
          <h1 className="text-2xl font-bold text-slate-900 truncate">{dataset.name}</h1>
          <p className="text-sm text-slate-500">
            {table
              ? `${table.rows.length.toLocaleString()} entries, each with ${table.columns.length} piece${
                  table.columns.length > 1 ? "s" : ""
                } of information`
              : `${dataset.text.split(/\s+/).length.toLocaleString()} words of readable text`}
            {offline && (
              <span className="inline-flex items-center gap-1 ml-2 text-amber-600">
                <WifiOff className="w-3.5 h-3.5" /> offline — still working
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          {table && (
            <button
              onClick={exportCsv}
              title="Save as a spreadsheet"
              className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => onDelete(dataset.id)}
            title="Throw this file away"
            className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex gap-1 border-b border-slate-200 mb-6 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === t.id
                ? "border-teal-600 text-teal-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "insights" && (
        <div className="space-y-4">
          <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 text-sm text-teal-800">
            Start here. These are the key things your file is telling us, in plain words.
          </div>
          {dataset.insights.map((ins, i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center shrink-0">
                  {ins.icon === "trend" && <TrendingUp className="w-4 h-4 text-teal-600" />}
                  {ins.icon === "distribution" && <PieIcon className="w-4 h-4 text-teal-600" />}
                  {ins.icon === "quality" && <BarChart3 className="w-4 h-4 text-teal-600" />}
                  {ins.icon === "summary" && <Lightbulb className="w-4 h-4 text-teal-600" />}
                  {ins.icon === "correlation" && <TrendingUp className="w-4 h-4 text-teal-600" />}
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 text-sm">{ins.title}</h3>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">{ins.body}</p>
                </div>
              </div>
            </div>
          ))}

          {dataset.keywords.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-900 text-sm">Words that come up the most</h3>
              <p className="text-xs text-slate-500 mt-0.5 mb-3">
                The bigger the word, the more it appears — a quick clue to what the file is really about.
              </p>
              <div className="flex flex-wrap gap-2">
                {dataset.keywords.slice(0, 15).map((k, i) => (
                  <span
                    key={k.word}
                    className="px-3 py-1 rounded-full font-medium"
                    style={{
                      backgroundColor: `${CHART_PALETTE[i % CHART_PALETTE.length]}18`,
                      color: CHART_PALETTE[i % CHART_PALETTE.length],
                      fontSize: `${Math.max(11, 18 - i * 0.5)}px`,
                    }}
                  >
                    {k.word} · {k.count} times
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "charts" && (
        <div className="space-y-4">
          {Object.keys(dataset.distributions).length === 0 &&
            Object.keys(dataset.stats).length === 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
                <Info className="w-6 h-6 text-slate-300 mx-auto mb-3" />
                This file didn't contain any tables or numbers I could draw, so there's nothing to
                chart here. If it's a document, head to{" "}
                <button onClick={() => setTab("ask")} className="text-teal-700 underline">
                  Ask a question
                </button>{" "}
                instead — you can still ask about what it says.
              </div>
            )}

          {Object.entries(dataset.distributions).map(([col, data]) => (
            <div key={col} className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-900 text-sm">How often each "{col}" appears</h3>
              <p className="text-xs text-slate-500 mt-0.5 mb-4">
                Longer bars mean something shows up more often. Hover over a slice of the pie to see
                its exact share.
              </p>
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">
                    Bar chart — length = how many
                  </p>
                  <BarChart data={data.slice(0, 8)} />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">
                    Pie chart — each slice = its share
                  </p>
                  <PieChart data={data.slice(0, 6)} />
                </div>
              </div>
            </div>
          ))}

          {table &&
            dataset.numericColumns.slice(0, 3).map((col) => {
              const values = table.rows.map((r) => Number(r[col])).filter((v) => !isNaN(v));
              const s = dataset.stats[col];
              if (!s) return null;
              return (
                <div key={col} className="bg-white rounded-xl border border-slate-200 p-5">
                  <h3 className="font-semibold text-slate-900 text-sm">The spread of "{col}"</h3>
                  <p className="text-xs text-slate-500 mt-0.5 mb-4">
                    Each column below groups entries whose values fall in the same range. Taller
                    columns mean more entries sit at that value.
                  </p>
                  <Histogram values={values} label={col} />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                    {(
                      [
                        ["Typical value", s.mean],
                        ["Middle value", s.median],
                        ["Lowest", s.min],
                        ["Highest", s.max],
                      ] as const
                    ).map(([label, v]) => (
                      <div key={label} className="bg-slate-50 rounded-lg p-3">
                        <p className="text-[10px] text-slate-400 uppercase tracking-wide">{label}</p>
                        <p className="text-lg font-semibold text-slate-900 tabular-nums">{fmtShort(v)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {tab === "data" && table && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <p className="text-xs text-slate-500 px-4 py-2.5 bg-slate-50 border-b border-slate-200">
            This is the same information as before, just shown as rows and columns — like a simple
            spreadsheet. Scroll sideways to see it all.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {table.columns.map((c) => (
                    <th key={c.name} className="text-left px-4 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.slice(0, 100).map((r, i) => (
                  <tr key={i} className="border-b border-slate-100 hover:bg-slate-50">
                    {table.columns.map((c) => (
                      <td key={c.name} className="px-4 py-2 text-slate-600 whitespace-nowrap max-w-64 truncate">
                        {String(r[c.name] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {table.rows.length > 100 && (
            <p className="text-xs text-slate-400 px-4 py-2 border-t border-slate-100">
              Showing the first 100 of {table.rows.length} entries — the charts above use all of them.
            </p>
          )}
        </div>
      )}

      {tab === "ask" && (
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col h-[60vh]">
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <Search className="w-8 h-8 text-slate-300 mb-3" />
                <p className="text-sm text-slate-600 mb-1">
                  Curious about something in your file? Just ask — like you'd ask a friend.
                </p>
                <p className="text-xs text-slate-400 mb-4">
                  For example: "What's a typical number?" or "Which one shows up the most?"
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      onClick={() => ask(s)}
                      className="text-xs px-3 py-1.5 rounded-full border border-slate-200 text-slate-600 hover:border-teal-400 hover:text-teal-700 transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                    m.role === "user"
                      ? "bg-teal-600 text-white rounded-br-md"
                      : "bg-slate-100 text-slate-800 rounded-bl-md"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-200 p-3 flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && ask(input)}
              placeholder="Ask anything about this file…"
              className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              onClick={() => ask(input)}
              disabled={!input.trim()}
              className="px-4 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-40 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
