/* Movers: the biggest changes against the compare period, across items, films, day-parts, channels and
   categories (Overview "What moved"). Each mover is a sentence-ready fact with the metric behind it. */
import { useMemo } from "react";
import type { Grain } from "./types";
import { agg, groupLabel, useAdminData, type AdminData } from "./hooks";
import { getMetric, metricValue } from "./registry";
import { delta } from "./compare";
import type { Delta } from "./types";

export interface Mover {
  key: string;
  grain: Grain;
  label: string;
  metric: string;
  value: number;
  prev: number;
  delta: Delta;
  /** Impact on the slice, in the metric's units × volume (₹ for sales). */
  impact: number;
}

const LENSES: { grain: Grain; metric: string; weightBy?: "admits" }[] = [
  { grain: "item", metric: "net_sales" },
  { grain: "movie", metric: "sph", weightBy: "admits" },
  { grain: "dayPart", metric: "sph", weightBy: "admits" },
  { grain: "channel", metric: "net_sales" },
  { grain: "category", metric: "net_sales" },
];

export function computeMovers(d: Pick<AdminData, "ctx" | "filters" | "compare">, limit = 5): { up: Mover[]; down: Mover[] } {
  if (!d.compare || d.compare.stackDays?.length) return { up: [], down: [] };
  const all: Mover[] = [];
  for (const lens of LENSES) {
    const cur = agg(d.ctx, d.filters, lens.grain);
    const prev = agg(d.ctx, d.compare, lens.grain);
    const def = getMetric(lens.metric);
    for (const [key, a] of cur) {
      const p = prev.get(key);
      if (!p) continue;
      const v = metricValue(lens.metric, a, d.ctx);
      const pv = metricValue(lens.metric, p, d.ctx);
      if (v == null || pv == null) continue;
      const dl = delta(v, pv, def);
      if (dl.noChange) continue;
      // ₹ impact: sales lenses use the change itself; per-head lenses scale by admits.
      const impact = lens.weightBy === "admits" ? (v - pv) * a.admits : v - pv;
      if (lens.weightBy === "admits" && a.admits < 300) continue;
      all.push({ key, grain: lens.grain, label: groupLabel(lens.grain, key, d.ctx), metric: lens.metric, value: v, prev: pv, delta: dl, impact });
    }
  }
  const up = all.filter((m) => m.impact > 0).sort((a, b) => b.impact - a.impact).slice(0, limit);
  const down = all.filter((m) => m.impact < 0).sort((a, b) => a.impact - b.impact).slice(0, limit);
  return { up, down };
}

export function useMovers(limit = 5): { up: Mover[]; down: Mover[] } {
  const { ctx, filters, compare } = useAdminData();
  return useMemo(() => computeMovers({ ctx, filters, compare }, limit), [ctx, filters, compare, limit]);
}
