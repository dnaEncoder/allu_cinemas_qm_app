/* CSV export: a real Blob download (UTF-8 with BOM so ₹ survives Excel). */
export type CsvCell = string | number | null | undefined;

function cell(v: CsvCell): string {
  if (v == null) return "";
  const s = typeof v === "number" ? (Number.isFinite(v) ? String(Math.round(v * 10000) / 10000) : "") : v;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: CsvCell[][]): string {
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

/** Download rows as `<filename>.csv`. */
export function downloadCsv(filename: string, rows: CsvCell[][]): void {
  const name = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  const blob = new Blob(["﻿", toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Slug for filenames: "Sales over time" → "sales-over-time". */
export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
