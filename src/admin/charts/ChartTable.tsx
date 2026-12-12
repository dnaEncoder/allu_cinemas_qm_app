/* The table-view twin every chart can render instead of its SVG (the accessible equivalent). */
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface ChartTableColumn {
  key: string;
  header: string;
  align?: "left" | "right";
  /** Format a raw cell value. */
  format?: (v: unknown) => ReactNode;
}

export interface ChartTableProps {
  columns: ChartTableColumn[];
  rows: Record<string, unknown>[];
  caption?: string;
  /** Max height before the table scrolls inside its own frame (px). Default 320. */
  maxHeight?: number;
  className?: string;
}

export function ChartTable({ columns, rows, caption, maxHeight = 320, className }: ChartTableProps) {
  return (
    <div className={cn("adm-scroll overflow-auto rounded-xs border border-hairline", className)} style={{ maxHeight }}>
      <table className="w-full border-collapse">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn(
                  "sticky top-0 z-[1] border-b border-hairline bg-surface px-3 py-2 text-overline whitespace-nowrap text-fg-2",
                  c.align === "right" ? "text-right" : "text-left",
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-3 py-6 text-center text-label text-fg-2">
                No data in this slice
              </td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-hairline last:border-b-0">
              {columns.map((c) => {
                const v = r[c.key];
                const right = c.align === "right" || (c.align == null && typeof v === "number");
                return (
                  <td key={c.key} className={cn("px-3 py-1.5 text-label font-medium whitespace-nowrap text-fg", right ? "text-right tnum" : "text-left")}>
                    {c.format ? c.format(v) : v == null ? "–" : String(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
