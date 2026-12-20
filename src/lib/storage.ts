import type { Dataset } from "./types";

const KEY = "datalens.datasets.v1";

export function saveDatasets(list: Dataset[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage full (large datasets); keep only the newest few.
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, 3)));
    } catch {
      localStorage.removeItem(KEY);
    }
  }
}

export function loadDatasets(): Dataset[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
