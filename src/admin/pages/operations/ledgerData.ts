/* Data for the Interval ledger: one cell per (day or week) × show slot, from the "interval" grouping. */
import { useMemo } from "react";
import { weekStartOf } from "../../data/calendar";
import { agg, useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";

export interface Cell {
  row: string;
  col: string;
  served: number;
  missed: number;
  orders: number;
  peak: number;
  shows: number[];
  state: "done" | "none" | "cancelled" | "later" | "live";
}

export interface LedgerData {
  rows: { key: string; label: string; sub?: string }[];
  cols: { key: string; screen: number; startMin: number; label: string }[];
  cells: Map<string, Cell>;
  byWeek: boolean;
  worst: Cell | null;
  below: number;
  total: number;
}

export function useLedger(): LedgerData {
  const { ds, ctx, filters } = useAdminData();
  return useMemo(() => {
    const byWeek = filters.to - filters.from + 1 > 35;
    const iv = agg(ctx, filters, "interval");
    const target = ctx.settings.targets.servedInInterval;
    const cols = new Map<string, LedgerData["cols"][number]>();
    const cells = new Map<string, Cell>();
    const rowKeys: string[] = [];
    for (let d = filters.from; d <= Math.min(filters.to, ds.today); d++) {
      const rk = byWeek ? String(weekStartOf(ds.weekday, d)) : String(d);
      if (!rowKeys.includes(rk)) rowKeys.push(rk);
      for (let i = ds.index.showsByDayStart[d]; i < ds.index.showsByDayStart[d + 1]; i++) {
        const sh = ds.shows[i];
        if (filters.screens.length && !filters.screens.includes(sh.screen)) continue;
        if (filters.movies.length && !filters.movies.includes(sh.movieId)) continue;
        const ck = `${sh.screen}-${sh.startMin}`;
        if (!cols.has(ck)) cols.set(ck, { key: ck, screen: sh.screen, startMin: sh.startMin, label: `S${sh.screen} ${F.minuteOfDay(sh.startMin).replace(" PM", "p").replace(" AM", "a")}` });
        const key = `${rk}|${ck}`;
        const c = cells.get(key) ?? { row: rk, col: ck, served: 0, missed: 0, orders: 0, peak: 0, shows: [], state: "none" as Cell["state"] };
        const a = iv.get(String(i));
        const win = ctx.intervalOf(i);
        c.shows.push(i);
        if (sh.cancelled) {
          if (c.state === "none" && !c.orders) c.state = "cancelled";
        } else if (d === ds.today && win.start - 10 * 60_000 > ctx.now) {
          if (!c.orders) c.state = "later";
        } else {
          if (a) {
            c.served += a.intervalServed;
            c.missed += a.intervalMissed;
            c.orders += a.intervalServed + a.intervalMissed;
            c.peak = Math.max(c.peak, a.peakOpenMax);
          }
          c.state = c.orders ? (d === ds.today && win.end > ctx.now ? "live" : "done") : c.state === "later" ? "later" : "none";
        }
        cells.set(key, c);
      }
    }
    const colList = [...cols.values()].sort((a, b) => a.startMin - b.startMin || a.screen - b.screen);
    const rows = rowKeys.map((k) => {
      const d = Number(k);
      if (byWeek) return { key: k, label: `w/c ${F.dateShort(ds.days[Math.max(0, d)] ?? ds.dayStart[0] + d * 86_400_000)}` };
      return { key: k, label: `${F.weekdayShort(ds.weekday[d])} ${F.dateShort(ds.days[d])}`, sub: ds.shortStaffedDays.includes(d) ? "Short-staffed" : undefined };
    });
    let worst: Cell | null = null;
    let below = 0;
    let total = 0;
    for (const c of cells.values()) {
      if (!c.orders || c.state === "live") continue;
      total++;
      const s = c.served / c.orders;
      if (s < target) below++;
      if (!worst || s < worst.served / worst.orders) worst = c;
    }
    return { rows, cols: colList, cells, byWeek, worst, below, total };
  }, [ds, ctx, filters]);
}

