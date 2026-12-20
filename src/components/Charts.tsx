import { useState } from "react";

export const CHART_PALETTE = [
  "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
  "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16",
];

interface Datum {
  label: string;
  value: number;
}

export function BarChart({ data, unit = "" }: { data: Datum[]; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="w-full space-y-1.5">
      {data.map((d, i) => (
        <div
          key={d.label + i}
          className="flex items-center gap-2 group"
          onMouseEnter={() => setHover(i)}
          onMouseLeave={() => setHover(null)}
        >
          <div className="w-28 shrink-0 text-xs text-right truncate text-slate-600" title={d.label}>
            {d.label}
          </div>
          <div className="flex-1 h-6 bg-slate-100 rounded overflow-hidden relative">
            <div
              className="h-full rounded transition-all duration-500 ease-out"
              style={{
                width: `${(d.value / max) * 100}%`,
                backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length],
                opacity: hover === null || hover === i ? 1 : 0.55,
              }}
            />
          </div>
          <div className="w-16 shrink-0 text-xs tabular-nums text-slate-500">
            {fmtTick(d.value)}
            {unit}
          </div>
        </div>
      ))}
    </div>
  );
}

export function PieChart({ data }: { data: Datum[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((a, d) => a + d.value, 0) || 1;

  let angle = -Math.PI / 2;
  const cx = 100;
  const cy = 100;
  const r = 88;

  const slices = data.map((d, i) => {
    const frac = d.value / total;
    const end = angle + frac * 2 * Math.PI;
    const large = frac > 0.5 ? 1 : 0;
    const x1 = cx + r * Math.cos(angle);
    const y1 = cy + r * Math.sin(angle);
    const x2 = cx + r * Math.cos(end);
    const y2 = cy + r * Math.sin(end);
    const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
    angle = end;
    return { path, d, i, frac };
  });

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg viewBox="0 0 200 200" className="w-44 h-44 shrink-0">
        {slices.map((s) => (
          <path
            key={s.i}
            d={s.path}
            fill={CHART_PALETTE[s.i % CHART_PALETTE.length]}
            stroke="white"
            strokeWidth="1.5"
            opacity={hover === null || hover === s.i ? 1 : 0.5}
            style={{ transition: "opacity 200ms, transform 200ms", cursor: "pointer" }}
            onMouseEnter={() => setHover(s.i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
        {hover !== null && (
          <text x={cx} y={cy - 4} textAnchor="middle" className="fill-slate-900 text-sm font-semibold">
            {fmtTick(data[hover].value)}
          </text>
        )}
        {hover !== null && (
          <text x={cx} y={cy + 14} textAnchor="middle" className="fill-slate-500 text-[11px]">
            {(slices[hover].frac * 100).toFixed(1)}%
          </text>
        )}
      </svg>
      <div className="grid grid-cols-1 gap-1 min-w-0">
        {data.map((d, i) => (
          <div
            key={d.label + i}
            className="flex items-center gap-2 text-xs"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span
              className="w-3 h-3 rounded-sm shrink-0"
              style={{ backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }}
            />
            <span className="text-slate-700 truncate max-w-36" title={d.label}>{d.label}</span>
            <span className="text-slate-400 tabular-nums ml-auto">
              {((d.value / total) * 100).toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Histogram({ values, label }: { values: number[]; label: string }) {
  if (values.length === 0) return null;
  const bins = Math.min(12, Math.max(5, Math.ceil(Math.sqrt(values.length))));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const counts = new Array(bins).fill(0);
  for (const v of values) {
    const idx = Math.min(bins - 1, Math.floor(((v - min) / span) * bins));
    counts[idx]++;
  }
  const maxCount = Math.max(...counts, 1);

  return (
    <div>
      <div className="flex items-end gap-0.5 h-36">
        {counts.map((c, i) => (
          <div key={i} className="flex-1 flex flex-col justify-end group relative">
            <div
              className="rounded-t transition-all duration-500"
              style={{ height: `${(c / maxCount) * 100}%`, backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }}
            />
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] text-slate-600 opacity-0 group-hover:opacity-100 bg-white px-1 rounded shadow border border-slate-200 pointer-events-none whitespace-nowrap">
              {c}
            </span>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-slate-400 mt-1">
        <span>{fmtTick(min)}</span>
        <span>{label}</span>
        <span>{fmtTick(max)}</span>
      </div>
    </div>
  );
}

function fmtTick(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
