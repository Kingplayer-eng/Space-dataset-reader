import type { Dataset, NumericStats } from "./types";

function tokenize(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function matchColumns(q: string, dataset: Dataset): { name: string; score: number }[] {
  const tokens = tokenize(q);
  return dataset.table
    ? dataset.table.columns
        .map((c) => {
          const colTokens = tokenize(c.name);
          let score = 0;
          for (const ct of colTokens) {
            if (tokens.includes(ct)) score += 3;
            else if (tokens.some((t) => ct.startsWith(t) && t.length > 3)) score += 1;
          }
          if (q.toLowerCase().includes(c.name.toLowerCase())) score += 5;
          return { name: c.name, score };
        })
        .filter((m) => m.score > 0)
        .sort((a, b) => b.score - a.score)
    : [];
}

function fmt(n: number): string {
  const rounded = Math.abs(n) >= 100 ? Math.round(n) : Number(n.toFixed(2));
  if (Math.abs(rounded) >= 1_000_000) return `${(rounded / 1_000_000).toFixed(1)} million`;
  if (Math.abs(rounded) >= 10_000) return `${(rounded / 1_000).toFixed(1)} thousand`;
  return rounded.toLocaleString();
}

export function answerQuestion(question: string, dataset: Dataset): string {
  const q = question.toLowerCase().trim();
  if (!q) return "Please type a question first.";

  const hasTable = dataset.table !== null;
  const table = dataset.table;

  const colMatches = hasTable ? matchColumns(q, dataset) : [];
  const primaryCol = colMatches[0]?.name;
  const numericTargets = colMatches
    .filter((m) => dataset.numericColumns.includes(m.name))
    .map((m) => m.name);

  const wantsAverage = /\b(average|mean|avg|typical)\b/.test(q);
  const wantsSum = /\b(total|sum|combined|overall|altogether)\b/.test(q);
  const wantsMax = /\b(max|maximum|highest|largest|biggest|most|top|best)\b/.test(q);
  const wantsMin = /\b(min|minimum|lowest|smallest|least|worst|bottom)\b/.test(q);
  const wantsCount = /\b(how many|count|number of|how much|rows|records|entries)\b/.test(q);
  const wantsRange = /\b(range|spread|from|between)\b/.test(q);

  if (!hasTable) {
    return answerFromText(q, dataset);
  }

  if (/\b(column|field|what (does|is) (in|this))\b/.test(q) && /\b(have|has|are|is|contain)\b/.test(q) && colMatches.length === 0) {
    return `Your file has ${table!.columns.length} kind${table!.columns.length > 1 ? "s" : ""} of information in it: ${table!.columns
      .map((c) => c.name)
      .join(", ")}. Each line in the file is one entry, and there are ${fmt(table!.rows.length)} entries in total.`;
  }

  if (wantsCount && !primaryCol) {
    return `There are ${fmt(table!.rows.length)} entries (lines of information) in your file, each with ${table!.columns.length} piece${
      table!.columns.length > 1 ? "s" : ""
    } of information.`;
  }

  if (numericTargets.length > 0 && (wantsAverage || wantsSum || wantsMax || wantsMin || wantsRange || wantsCount)) {
    const colName = numericTargets[0];
    const s: NumericStats | undefined = dataset.stats[colName];
    if (!s) return `I could not work out the numbers for "${colName}".`;

    if (wantsAverage) {
      return `The typical value of "${colName}" is about ${fmt(s.mean)}. That's the average — if every entry shared equally, each one would have ${fmt(
        s.mean
      )}. For half of the entries it's more, and for half it's less.`;
    }
    if (wantsSum) {
      return `Added all together, "${colName}" comes to ${fmt(s.sum)} across all ${fmt(s.count)} entries.`;
    }
    if (wantsMax || wantsMin) {
      const matchRow = table!.rows.find((r) => Number(r[colName]) === (wantsMax ? s.max : s.min));
      const label = matchRow
        ? Object.entries(matchRow)
            .filter(([k, v]) => k !== colName && typeof v === "string" && String(v).trim() !== "")
            .map(([, v]) => v)
            .slice(0, 2)
            .join(" — ")
        : "";
      return `The ${wantsMax ? "highest" : "lowest"} "${colName}" is ${fmt(
        wantsMax ? s.max : s.min
      )}.${label ? ` It belongs to: ${label}.` : ""}`;
    }
    if (wantsRange) {
      return `"${colName}" spans from ${fmt(s.min)} at the low end to ${fmt(s.max)} at the high end. Half of the entries are below ${fmt(
        s.median
      )}.`;
    }
    return `"${colName}" has ${fmt(s.count)} entries with numbers in it.`;
  }

  if (primaryCol && dataset.categoryColumns.includes(primaryCol)) {
    const dist = dataset.distributions[primaryCol];
    if (dist && dist.length > 0) {
      const total = dist.reduce((a, d) => a + d.value, 0);
      const top = dist[0];
      if (wantsMax || /\b(most|common|frequent|popular)\b/.test(q)) {
        return `The most common "${primaryCol}" is "${top.label}" — it shows up ${fmt(top.value)} times, which is about ${(
          (top.value / total) *
          100
        ).toFixed(0)}% of your file.`;
      }
      return `Here's how the "${primaryCol}" values stack up: ${dist
        .slice(0, 5)
        .map((d) => `${d.label} shows up ${fmt(d.value)} times`)
        .join("; ")}. "${top.label}" leads the pack with about ${((top.value / total) * 100).toFixed(0)}% of the total.`;
    }
  }

  if (primaryCol) {
    const values = table!.rows.slice(0, 5).map((r) => r[primaryCol]);
    return `"${primaryCol}" is one of the kinds of information in your file. Its first few entries read: ${values
      .map((v) => String(v))
      .join(", ")}. ${
      numericTargets.includes(primaryCol)
        ? "It holds numbers, so try asking for its average, total, or the highest and lowest values."
        : "It holds labels or names, so try asking which one shows up most often."
    }`;
  }

  if (wantsAverage || wantsSum || wantsMax || wantsMin) {
    return `I'd love to help with that, but I couldn't tell which part of your file you're asking about. The number columns available are: ${dataset.numericColumns
      .map((n) => `"${n}"`)
      .join(", ")}. Try asking, for example, "What is the average ${dataset.numericColumns[0] ?? "value"}?"`;
  }

  return answerFromText(q, dataset);
}

function answerFromText(q: string, dataset: Dataset): string {
  const qTokens = tokenize(q).filter((t) => t.length > 2);
  if (qTokens.length === 0) return "Could you rephrase that as a question about the document?";

  const sentences = dataset.text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);

  const scored = sentences
    .map((s) => {
      const lower = s.toLowerCase();
      let score = 0;
      for (const t of qTokens) {
        if (lower.includes(t)) score += t.length > 4 ? 2 : 1;
      }
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (scored.length === 0) {
    return `I searched the whole document but couldn't find anything about "${qTokens
      .slice(0, 4)
      .join(" ")}". Try using words you know appear in it, like: ${
      dataset.keywords.slice(0, 5).map((k) => k.word).join(", ") || "any topic you see in the text"
    }.`;
  }

  const lead =
    scored.length > 1
      ? "I found these parts of the document that best match your question:"
      : "Here's the part of the document that best matches your question:";
  return `${lead}\n\n${scored.map((x, i) => `${i + 1}. ${x.s}`).join("\n\n")}`;
}

export function suggestQuestions(dataset: Dataset): string[] {
  if (dataset.table) {
    const qs: string[] = [];
    if (dataset.numericColumns[0]) {
      qs.push(`What's a typical ${dataset.numericColumns[0]}?`);
      qs.push(`What's the highest ${dataset.numericColumns[0]}?`);
    }
    if (dataset.categoryColumns[0]) {
      qs.push(`Which ${dataset.categoryColumns[0]} shows up most?`);
    }
    qs.push(`How much information is in this file?`);
    return qs.slice(0, 4);
  }
  const top = dataset.keywords.slice(0, 3).map((k) => k.word);
  return [
    top[0] ? `What does the document say about ${top[0]}?` : "What is this document about?",
    top[1] ? `Tell me about ${top[1]}.` : "What are the main topics?",
    "Summarize the key points.",
  ];
}
