/* MetricCtx: everything a metric needs besides its accumulator — the dataset, the store's current
   state (catalog, costs, settings, show overrides), the live overlay and "now". One ctx per
   (dataset, store revision, now bucket); hooks share it through AdminDataContext. */
import { MIN_MS } from "../data/calendar";
import { rosterAt } from "../data/entities";
import { buildLive, type LiveOverlay, type LiveSegment } from "../data/live";
import type { CatalogItem, Dataset, DiscountDef, Ingredient, Recipe, ShowOverride } from "../data/types";
import type { Settings } from "../state/settings";
import { buildCostTable, type CostTable } from "./costing";

export interface StoreSnapshot {
  rev: number;
  catalog: CatalogItem[];
  ingredients: Ingredient[];
  recipes: Recipe[];
  discounts: DiscountDef[];
  showOverrides: Record<string, ShowOverride>;
  settings: Settings;
  /** Catalog/discount states over today, for the live slice (first = base). */
  liveStates: { at: number; catalog: CatalogItem[]; discounts: DiscountDef[] }[];
}

export interface MetricCtx {
  /** Cache key: dataset + revision + now bucket. */
  key: string;
  ds: Dataset;
  rev: number;
  now: number;
  /** Minutes from today's midnight (may exceed 1440 after midnight). */
  nowMin: number;
  settings: Settings;
  catalog: CatalogItem[];
  cost: CostTable;
  discounts: DiscountDef[];
  live: LiveOverlay | null;
  showOverrides: Record<string, ShowOverride>;
  /** Interval window of a show honouring overrides (today's not-yet-started shows and future). */
  intervalOf: (showIdx: number) => { start: number; end: number };
  /** Rostered staff for a day and hour (10..25), with short-staffed days applied. */
  staffAt: (day: number, hour: number) => { counter: number; runners: number };
  /** Cumulative points issued / redeemed through day d (for liability). */
  pointsCum: { issued: Float64Array; redeemed: Float64Array };
  /** Today's spans [from, to) an item was made unavailable in the admin (live slice). */
  liveUnavailable: Map<number, [number, number][]>;
}

const costCache = new Map<string, CostTable>();

export function buildCtx(ds: Dataset, s: StoreSnapshot, now: number): MetricCtx {
  const nowMin = Math.floor((now - ds.dayStart[ds.today]) / MIN_MS);
  const costKey = `${ds.id}|${s.rev}`;
  let cost = costCache.get(costKey);
  if (!cost) {
    cost = buildCostTable(s.catalog, s.ingredients, s.recipes);
    if (costCache.size > 8) costCache.delete(costCache.keys().next().value!);
    costCache.set(costKey, cost);
  }
  const segments: LiveSegment[] = s.liveStates.map((st, i) => ({
    at: i === 0 ? -Infinity : st.at,
    catalog: st.catalog,
    discounts: st.discounts,
    cost: i === s.liveStates.length - 1 ? cost! : buildCostTable(st.catalog, s.ingredients, s.recipes),
  }));
  const live = buildLive(ds, segments);
  const short = new Set(ds.shortStaffedDays);
  const overrides = s.showOverrides;
  return {
    key: `${ds.id}|${s.rev}|${Math.floor(now / 15_000)}`,
    ds,
    rev: s.rev,
    now,
    nowMin,
    settings: s.settings,
    catalog: s.catalog,
    cost,
    discounts: s.discounts,
    live,
    showOverrides: overrides,
    intervalOf: (i) => {
      const sh = ds.shows[i];
      const ov = overrides[sh.id];
      if (!ov || (sh.day === ds.today && sh.startAt <= now) || sh.day < ds.today) return { start: sh.intervalStartAt, end: sh.intervalEndAt };
      const start = sh.startAt + (ov.startShiftMin ?? 0) * MIN_MS + (ov.intervalOffsetMin != null ? ov.intervalOffsetMin * MIN_MS : sh.intervalStartAt - sh.startAt);
      return { start, end: start + (ov.intervalLenMin ?? (sh.intervalEndAt - sh.intervalStartAt) / MIN_MS) * MIN_MS };
    },
    staffAt: (day, hour) => {
      const b = rosterAt(ds.roster, ds.weekday[day], hour);
      const cut = short.has(day);
      return { counter: Math.max(1, b.counterStaff - (cut ? 2 : 0)), runners: Math.max(1, b.runners - (cut ? 1 : 0)) };
    },
    pointsCum: pointsCumFor(ds),
    liveUnavailable: unavailableSpans(s, now),
  };
}

const pointsCache = new WeakMap<Dataset, MetricCtx["pointsCum"]>();
function pointsCumFor(ds: Dataset): MetricCtx["pointsCum"] {
  const hit = pointsCache.get(ds);
  if (hit) return hit;
  const issued = new Float64Array(ds.days.length);
  const redeemed = new Float64Array(ds.days.length);
  for (const o of ds.orders) {
    if (o.cancelledAt != null) continue;
    issued[o.day] += o.pointsEarned;
    redeemed[o.day] += o.pointsRedeemed;
  }
  for (let d = 1; d < issued.length; d++) {
    issued[d] += issued[d - 1];
    redeemed[d] += redeemed[d - 1];
  }
  const v = { issued, redeemed };
  pointsCache.set(ds, v);
  return v;
}

function unavailableSpans(s: StoreSnapshot, now: number): Map<number, [number, number][]> {
  const out = new Map<number, [number, number][]>();
  const st = s.liveStates;
  for (let k = 1; k < st.length; k++) {
    const to = k + 1 < st.length ? st[k + 1].at : now;
    if (to <= st[k].at) continue;
    st[k].catalog.forEach((c, i) => {
      if (c.available || c.archived) return;
      const list = out.get(i) ?? [];
      const last = list[list.length - 1];
      if (last && last[1] === st[k].at) last[1] = to;
      else list.push([st[k].at, to]);
      out.set(i, list);
    });
  }
  return out;
}
