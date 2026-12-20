import type { TableData, ValueType } from "./types";

export type ProgressFn = (stage: string, pct: number) => void;

export function parseCSV(text: string): TableData {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim());
      field = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== "")) rows.push(row);

  if (rows.length === 0) throw new Error("No rows found in the file.");

  const delimiter = detectDelimiter(text);
  if (delimiter !== ",") {
    return parseDelimited(text, delimiter);
  }

  const header = rows[0];
  const dataRows = rows.slice(1);
  const columns = header.map((name, i) => {
    const values = dataRows.map((r) => r[i] ?? "");
    return {
      name: name || `Column ${i + 1}`,
      type: detectType(values),
      distinct: new Set(values.filter((v) => v !== "")).size,
      missing: values.filter((v) => v === "").length,
    };
  });

  const parsed = dataRows.map((r) => {
    const obj: Record<string, string | number> = {};
    header.forEach((name, i) => {
      const v = r[i] ?? "";
      const col = columns[i];
      obj[name || `Column ${i + 1}`] = col.type === "number" ? (Number(v) || 0) : v;
    });
    return obj;
  });

  return { columns, rows: parsed };
}

function detectDelimiter(text: string): string {
  const firstLine = text.split("\n")[0] ?? "";
  const tabs = (firstLine.match(/\t/g) ?? []).length;
  const semis = (firstLine.match(/;/g) ?? []).length;
  const pipes = (firstLine.match(/\|/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  if (tabs > commas && tabs >= semis && tabs >= pipes) return "\t";
  if (semis > commas && semis > pipes) return ";";
  if (pipes > commas && pipes > semis) return "|";
  return ",";
}

function parseDelimited(text: string, delim: string): TableData {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  const header = lines[0].split(delim).map((h) => h.trim());
  const dataLines = lines.slice(1);
  const columns = header.map((name, i) => {
    const values = dataLines.map((l) => (l.split(delim)[i] ?? "").trim());
    return {
      name: name || `Column ${i + 1}`,
      type: detectType(values),
      distinct: new Set(values.filter((v) => v !== "")).size,
      missing: values.filter((v) => v === "").length,
    };
  });
  const rows = dataLines.map((l) => {
    const parts = l.split(delim);
    const obj: Record<string, string | number> = {};
    header.forEach((name, i) => {
      const v = (parts[i] ?? "").trim();
      obj[name || `Column ${i + 1}`] = columns[i].type === "number" ? (Number(v) || 0) : v;
    });
    return obj;
  });
  return { columns, rows };
}

function detectType(values: string[]): ValueType {
  const nonEmpty = values.filter((v) => v !== "");
  if (nonEmpty.length === 0) return "text";
  const numeric = nonEmpty.filter((v) => v !== "" && !isNaN(Number(v.replace(/[%,$€£\s]/g, ""))));
  if (numeric.length / nonEmpty.length > 0.85) return "number";
  return "text";
}

export async function extractPdfText(file: File, onProgress: ProgressFn): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buffer }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress(`Reading page ${i} of ${pdf.numPages}`, (i / pdf.numPages) * 100);
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pages.push(pageText);
  }
  return pages.join("\n\n");
}

export async function extractImageText(file: File, onProgress: ProgressFn): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: "/tesseract/dist/worker.min.js",
    corePath: "/tesseract/core",
    langPath: "/tesseract/tessdata",
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") {
        onProgress("Reading text from image", m.progress * 100);
      }
    },
  });
  const result = await worker.recognize(file);
  await worker.terminate();
  return result.data.text;
}

export function splitLinesToTable(text: string): TableData | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 3) return null;

  const delimiters = [",", "\t", ";", "|"];
  let best: { delim: string; count: number } | null = null;
  for (const d of delimiters) {
    const count = lines[0].split(d).length;
    if (count >= 2 && (!best || count > best.count)) best = { delim: d, count };
  }

  if (best) {
    try {
      const csvText = lines.join("\n");
      return parseDelimited(csvText, best.delim);
    } catch {
      return null;
    }
  }

  // Try "Label: Number" patterns on each line
  const pattern = /^(.+?):\s*([\d,]+\.?\d*)\s*%?$/;
  const matches = lines.map((l) => l.match(pattern)).filter(Boolean) as RegExpMatchArray[];
  if (matches.length >= 3) {
    const rows = matches.map((m) => ({
      Label: m[1].trim(),
      Value: Number(m[2].replace(/,/g, "")),
    }));
    return {
      columns: [
        { name: "Label", type: "text", distinct: rows.length, missing: 0 },
        { name: "Value", type: "number", distinct: rows.length, missing: 0 },
      ],
      rows,
    };
  }

  return null;
}
