import { useEffect, useState } from "react";
import { Database, WifiOff, HardDriveDownload, Trash2, Lock } from "lucide-react";

const EARTH_BG =
  "https://images.pexels.com/photos/30596249/pexels-photo-30596249.jpeg?auto=compress&cs=tinysrgb&w=1920";
import UploadZone from "@/components/UploadZone";
import Dashboard from "@/components/Dashboard";
import { saveDatasets, loadDatasets } from "@/lib/storage";
import type { Dataset } from "@/lib/types";

export default function App() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [active, setActive] = useState<Dataset | null>(null);
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    setDatasets(loadDatasets());
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  function upsert(d: Dataset) {
    const next = [d, ...datasets.filter((x) => x.id !== d.id)].slice(0, 20);
    setDatasets(next);
    saveDatasets(next);
    setActive(d);
  }

  function remove(id: string) {
    const next = datasets.filter((d) => d.id !== id);
    setDatasets(next);
    saveDatasets(next);
    if (active?.id === id) setActive(null);
  }

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-900">
      <div
        className="fixed inset-0 -z-20 bg-cover bg-center"
        style={{
          backgroundImage: `url(${EARTH_BG})`,
          filter: "blur(6px) brightness(0.55) saturate(1.2)",
          transform: "scale(1.06)",
        }}
      />
      <div className="fixed inset-0 -z-10 stars opacity-60" />
      <div className="fixed inset-0 -z-10 bg-slate-950/30" />
      <header className="sticky top-0 z-10 bg-slate-950/70 backdrop-blur border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <button
            onClick={() => setActive(null)}
            className="flex items-center gap-2 font-semibold text-white"
          >
            <div className="w-7 h-7 rounded-lg bg-teal-500 flex items-center justify-center">
              <HardDriveDownload className="w-4 h-4 text-white" />
            </div>
            DataLens
          </button>
          <div className="flex items-center gap-3">
            {datasets.length > 0 && (
              <button
                onClick={() => setActive(null)}
                className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white"
              >
                <Database className="w-4 h-4" />
                Saved ({datasets.length})
              </button>
            )}
            {offline && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-300 bg-amber-500/10 border border-amber-400/30 px-2 py-0.5 rounded-full">
                <WifiOff className="w-3 h-3" /> Offline
              </span>
            )}
          </div>
        </div>
      </header>

      {active ? (
        <Dashboard
          dataset={active}
          onBack={() => setActive(null)}
          onDelete={remove}
          offline={offline}
        />
      ) : (
        <>
          <UploadZone onLoaded={upsert} offline={offline} />
          {datasets.length > 0 && (
            <div className="max-w-3xl mx-auto px-4 pb-16">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
                  Saved files
                </h2>
                <p className="inline-flex items-center gap-1 text-xs text-teal-300 bg-teal-500/10 border border-teal-400/30 px-2 py-0.5 rounded-full">
                  <Lock className="w-3 h-3" /> Private — stored only on this device
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {datasets.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => setActive(d)}
                    className="bg-white/10 backdrop-blur-md rounded-xl border border-white/15 p-4 text-left hover:border-teal-400/60 hover:shadow-lg hover:shadow-teal-500/10 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-white truncate">{d.name}</p>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] uppercase text-slate-300 bg-white/10 px-1.5 py-0.5 rounded">
                          {d.source}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            remove(d.id);
                          }}
                          title="Delete this file"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {d.table
                        ? `${d.table.rows.length} rows · ${d.table.columns.length} columns`
                        : `${d.text.split(/\s+/).length.toLocaleString()} words`}
                      {" · "}
                      {new Date(d.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-4 text-center">
                Your files are never uploaded anywhere. Everything is read and stored on your own
                device, and deleting a file here erases it completely.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
