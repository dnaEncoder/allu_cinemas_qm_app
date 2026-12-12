/* Per-show figures for one trading day, read from the registry through useBreakdown (show grain),
   always across every screen and film: the page is the whole schedule, whatever dimension filters
   another page left in the URL. Plus the actual interval-order load per 5 minutes for the strip. */
import { useMemo } from "react";
import { MIN_MS } from "../../data/calendar";
import type { MetricCtx } from "../../metrics/context";
import { useAdminData, useBreakdown } from "../../metrics/hooks";
import type { Filters } from "../../metrics/types";
import { forEachOrder } from "../menu/common";
import { SLOT_MS } from "./model";
import "./metrics";

export function dayFilters(day: number): Partial<Filters> {
  return { from: day, to: day, screens: [], movies: [], channels: [] };
}

export interface ShowFigures {
  orders: number | null;
  net: number | null;
  sph: number | null;
  served: number | null;
  preorders: number | null;
  admitted: number | null;
  occupancy: number | null;
}

export function useShowFigures(day: number): Map<number, ShowFigures> {
  const opts = { filters: dayFilters(day), noCompare: true, includeEmpty: false };
  const orders = useBreakdown("orders", "show", opts);
  const net = useBreakdown("net_sales", "show", opts);
  const sph = useBreakdown("sph", "show", opts);
  const served = useBreakdown("served_in_interval", "show", opts);
  const pre = useBreakdown("sc_interval_preorders", "show", opts);
  const admits = useBreakdown("admits", "show", opts);
  const occ = useBreakdown("occupancy", "show", opts);
  return useMemo(() => {
    const out = new Map<number, ShowFigures>();
    const get = (k: string) => {
      const i = Number(k);
      let f = out.get(i);
      if (!f) out.set(i, (f = { orders: null, net: null, sph: null, served: null, preorders: null, admitted: null, occupancy: null }));
      return f;
    };
    for (const r of orders) get(r.key).orders = r.value;
    for (const r of net) get(r.key).net = r.value;
    for (const r of sph) get(r.key).sph = r.value;
    for (const r of served) get(r.key).served = r.value;
    for (const r of pre) get(r.key).preorders = r.value;
    for (const r of admits) get(r.key).admitted = r.value;
    for (const r of occ) get(r.key).occupancy = r.value;
    return out;
  }, [orders, net, sph, served, pre, admits, occ]);
}

/** Interval-window orders reaching the counter per 5-minute slot (released pre-orders count at
 *  release). Null for slots after now. Same slice rules as the metric layer (forEachOrder). */
export function actualLoad(ctx: MetricCtx, day: number): (number | null)[] {
  const base = ctx.ds.dayStart[day] + 600 * MIN_MS;
  const n = 192;
  const out: (number | null)[] = new Array(n).fill(0);
  forEachOrder(
    ctx,
    { from: day, to: day, screens: [], movies: [], channels: [] },
    (v) => {
      if (v.o.window !== "interval") return;
      const t = v.o.releasedAt ?? v.o.placedAt;
      if (day === ctx.ds.today && t > ctx.now) return;
      const k = Math.floor((t - base) / SLOT_MS);
      if (k >= 0 && k < n) out[k] = (out[k] ?? 0) + 1;
    },
    { lines: false },
  );
  if (day === ctx.ds.today) for (let k = 0; k < n; k++) if (base + k * SLOT_MS > ctx.now) out[k] = null;
  return out;
}

export function useActualLoad(day: number): (number | null)[] {
  const { ctx } = useAdminData();
  return useMemo(() => actualLoad(ctx, day), [ctx, day]);
}
