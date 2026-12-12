/* Source and severity metadata (non-component exports). */
import { CircleAlert, CircleCheck, Info, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import type { SourceId } from "../data/types";
import { inr } from "../metrics/format";

export const SOURCE_META: Record<SourceId, { short: string; name: string }> = {
  APP: { short: "APP", name: "Guest app" },
  CTR: { short: "CTR", name: "Counter" },
  BO: { short: "BO", name: "Box-office feed (simulated)" },
  CV: { short: "CV preview", name: "Computer vision (simulated preview)" },
  RCP: { short: "RCP", name: "Recipes and menu (admin)" },
  CFG: { short: "CFG", name: "Settings: targets, roster, labour rate" },
};

export type Severity = "critical" | "serious" | "warning" | "ok" | "info";

export const SEVERITY_META: Record<Severity, { label: string; icon: LucideIcon; iconCls: string; word: string; soft: string }> = {
  critical: { label: "Critical", icon: OctagonAlert, iconCls: "text-danger", word: "text-danger", soft: "bg-danger-soft" },
  serious: { label: "Serious", icon: TriangleAlert, iconCls: "text-danger", word: "text-fg", soft: "bg-danger-soft" },
  warning: { label: "Warning", icon: CircleAlert, iconCls: "text-warning", word: "text-fg", soft: "bg-warning-soft" },
  ok: { label: "OK", icon: CircleCheck, iconCls: "text-success", word: "text-fg", soft: "bg-success-soft" },
  info: { label: "Info", icon: Info, iconCls: "text-fg-2", word: "text-fg", soft: "bg-tonal" },
};

function fmtRange(v: number, prefix?: string) {
  return prefix === "₹" ? inr(v) : String(v);
}

/** "Minimum ₹1" / "Maximum ₹9,999" / null. */
export function rangeError(v: number | null, min?: number, max?: number, prefix?: string): string | null {
  if (v == null) return null;
  if (min != null && v < min) return `Minimum ${fmtRange(min, prefix)}`;
  if (max != null && v > max) return `Maximum ${fmtRange(max, prefix)}`;
  return null;
}
