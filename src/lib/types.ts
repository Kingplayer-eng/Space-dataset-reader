export type ValueType = "number" | "text" | "date";

export interface Column {
  name: string;
  type: ValueType;
  distinct: number;
  missing: number;
}

export interface TableData {
  columns: Column[];
  rows: Record<string, string | number>[];
}

export interface NumericStats {
  mean: number;
  median: number;
  min: number;
  max: number;
  sum: number;
  std: number;
  count: number;
}

export interface Insight {
  icon: "trend" | "distribution" | "quality" | "summary" | "correlation";
  title: string;
  body: string;
}

export interface Keyword {
  word: string;
  count: number;
}

export interface Dataset {
  id: string;
  name: string;
  source: "pdf" | "csv" | "text" | "image";
  createdAt: number;
  table: TableData | null;
  text: string;
  keywords: Keyword[];
  insights: Insight[];
  stats: Record<string, NumericStats>;
  distributions: Record<string, { label: string; value: number }[]>;
  numericColumns: string[];
  categoryColumns: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}
