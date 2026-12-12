/* Inventory status words and the "Soon" reason, shared by the table, list and chart picker. */
import type { Severity } from "../../ui/meta";
import type { StockStatus } from "./model";

export const SOON_TIP = "Available when Inventory launches";

export const STATUS_META: Record<StockStatus, { severity: Severity; label: string; rank: number }> = {
  out: { severity: "critical", label: "Out", rank: 0 },
  reorder: { severity: "serious", label: "Reorder", rank: 1 },
  low: { severity: "warning", label: "Low", rank: 2 },
  ok: { severity: "ok", label: "OK", rank: 3 },
};
