import type { Dataset, Insight, Keyword, NumericStats, TableData } from "./types";

const STOP_WORDS = new Set(
  `a an and are as at be by for from has have how in is it its of on or that the this to was were what when where which who will with`
    .split(/\s+/)
);

export function computeNumericStats(values: number[]): NumericStats | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return {
    mean,
    median: sorted[Math.floor(sorted.length / 2)],
    min: sorted[0],
    max: sorted[sorted.length - 1],
    sum,
    std: Math.sqrt(variance),
    count: values.length,
  };
}

export function extractKeywords(text: string, limit = 20): Keyword[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function distribution(
  rows: Record<string, string | number>[],
  col: string,
  topN = 10
): { label: string; value: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const v = String(row[col] ?? "—");
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, topN);
}

function fmt(n: number): string {
  const rounded = Math.abs(n) >= 100 ? Math.round(n) : Number(n.toFixed(2));
  if (Math.abs(rounded) >= 1_000_000) return `${(rounded / 1_000_000).toFixed(1)} million`;
  if (Math.abs(rounded) >= 10_000) return `${(rounded / 1_000).toFixed(1)} thousand`;
  return rounded.toLocaleString();
}

export function fmtShort(n: number): string {
  return fmt(n);
}

export function analyze(
  name: string,
  source: Dataset["source"],
  table: TableData | null,
  text: string
): Omit<Dataset, "id" | "createdAt"> {
  const stats: Record<string, NumericStats> = {};
  const distributions: Record<string, { label: string; value: number }[]> = {};
  const numericColumns: string[] = [];
  const categoryColumns: string[] = [];
  const insights: Insight[] = [];

  if (table) {
    for (const col of table.columns) {
      if (col.type === "number") {
        numericColumns.push(col.name);
        const values = table.rows
          .map((r) => Number(r[col.name]))
          .filter((v) => !isNaN(v));
        const s = computeNumericStats(values);
        if (s) stats[col.name] = s;
      } else if (col.distinct <= 30 && col.distinct > 1) {
        categoryColumns.push(col.name);
        distributions[col.name] = distribution(table.rows, col.name);
      }
    }

    const totalCells = table.rows.length * table.columns.length;
    const missingCells = table.columns.reduce((acc, c) => acc + c.missing, 0);
    const completeness = totalCells > 0 ? ((totalCells - missingCells) / totalCells) * 100 : 100;

    insights.push({
      icon: "summary",
      title: "What's inside your file",
      body: `This file holds ${fmt(table.rows.length)} entries (lines of information). Each entry has ${table.columns.length} piece${
        table.columns.length > 1 ? "s" : ""
      } of information: ${table.columns.map((c) => c.name).join(", ")}.`,
    });

    if (missingCells === 0) {
      insights.push({
        icon: "quality",
        title: "Is anything missing?",
        body: "Good news — every entry is complete. Nothing is blank, so the numbers below can be trusted as they are.",
      });
    } else {
      const worst = [...table.columns].filter((c) => c.missing > 0).sort((a, b) => b.missing - a.missing)[0];
      insights.push({
        icon: "quality",
        title: "Is anything missing?",
        body: `Mostly complete (${completeness.toFixed(0)}% filled in). The category with the most blanks is "${
          worst.name
        }" — ${fmt(worst.missing)} entries have nothing written there. Blanks don't break anything, but keep them in mind.`,
      });
    }

    for (const [col, s] of Object.entries(stats)) {
      insights.push({
        icon: "distribution",
        title: `The numbers in "${col}"`,
        body: `They go from ${fmt(s.min)} at the lowest to ${fmt(s.max)} at the highest. A typical value is about ${fmt(
          s.mean
        )} — that's the average, meaning if all entries shared everything equally, each would have ${fmt(s.mean)}.`,
      });
    }

    for (const [col, dist] of Object.entries(distributions)) {
      if (dist.length < 2) continue;
      const total = dist.reduce((a, d) => a + d.value, 0);
      const top = dist[0];
      const pct = ((top.value / total) * 100).toFixed(0);
      insights.push({
        icon: "distribution",
        title: `Which "${col}" shows up most`,
        body: `"${top.label}" is the clear winner — it appears ${fmt(top.value)} times, which is about ${pct}% of everything. ${
          dist[1]
            ? `Next come ${dist
                .slice(1, 3)
                .map((d) => `"${d.label}" (${fmt(d.value)})`)
                .join(" and ")}.`
            : ""
        }`,
      });
    }
  }

  if (text.trim()) {
    const words = text.trim().split(/\s+/).length;
    const topWords = extractKeywords(text, 6).map((k) => k.word);
    insights.push({
      icon: "trend",
      title: "What the document talks about",
      body: `It contains about ${fmt(words)} words of readable text. The topics that come up most are: ${
        topWords.length > 0 ? topWords.join(", ") : "not enough repeated words to tell"
      }. Think of these as the main subjects of the document.`,
    });
  }

  return {
    name,
    source,
    table,
    text,
    keywords: text.trim() ? extractKeywords(text) : [],
    insights,
    stats,
    distributions,
    numericColumns,
    categoryColumns,
  };
}
