/* Dataset build + prebuilt lookups, cached per (seed, today). Deterministic. */
import { SCREENS, BASE_PRODUCTS } from "./entities";
import { generate } from "./generator";
import type { Dataset, DatasetIndex } from "./types";
import { WINDOW_DAYS } from "./calendar";

const cache = new Map<string, Dataset>();

export function datasetKey(seed: number, todayIso: string): string {
  return `${seed}:${todayIso}`;
}

export function getDataset(seed: number, todayIso: string): Dataset {
  const key = datasetKey(seed, todayIso);
  const hit = cache.get(key);
  if (hit) return hit;
  const t0 = performance.now();
  const g = generate(seed, todayIso);
  const index = buildIndex(g);
  const ds: Dataset = {
    id: key,
    seed,
    today: WINDOW_DAYS - 1,
    days: g.days,
    dayStart: g.dayStart,
    weekday: g.weekday,
    screens: SCREENS,
    films: g.films,
    shows: g.shows,
    orders: g.orders,
    lines: g.lines,
    sessions: g.sessions,
    guests: g.guests,
    cv: g.cv,
    stockouts: g.stockouts,
    pauses: g.pauses,
    roster: g.roster,
    shortStaffedDays: g.shortStaffedDays,
    annotations: g.annotations,
    index,
    buildMs: 0,
  };
  ds.buildMs = Math.round(performance.now() - t0);
  // Keep at most two datasets (seed switches) in memory.
  if (cache.size >= 2) cache.delete(cache.keys().next().value!);
  cache.set(key, ds);
  return ds;
}

export function peekDataset(seed: number, todayIso: string): Dataset | undefined {
  return cache.get(datasetKey(seed, todayIso));
}

function buildIndex(g: ReturnType<typeof generate>): DatasetIndex {
  const D = WINDOW_DAYS;
  const ordersByDayStart = new Int32Array(D + 1);
  {
    let k = 0;
    for (let d = 0; d < D; d++) {
      ordersByDayStart[d] = k;
      while (k < g.orders.length && g.orders[k].day === d) k++;
    }
    ordersByDayStart[D] = g.orders.length;
  }
  const showsByDayStart = new Int32Array(D + 1);
  {
    let k = 0;
    for (let d = 0; d < D; d++) {
      showsByDayStart[d] = k;
      while (k < g.shows.length && g.shows[k].day === d) k++;
    }
    showsByDayStart[D] = g.shows.length;
  }
  const perShow: number[][] = g.shows.map(() => []);
  g.orders.forEach((o, i) => perShow[o.showIdx].push(i));
  const perProduct: number[][] = BASE_PRODUCTS.map(() => []);
  g.lines.forEach((l, i) => perProduct[l.productIdx].push(i));
  const guestFirstDay = new Int16Array(g.guests.length).fill(-1);
  const guestOrderDays = new Map<number, number[]>();
  for (const o of g.orders) {
    if (o.guestId == null || o.cancelledAt != null) continue;
    if (guestFirstDay[o.guestId] < 0) guestFirstDay[o.guestId] = o.day;
    const arr = guestOrderDays.get(o.guestId);
    if (arr) {
      if (arr[arr.length - 1] !== o.day) arr.push(o.day);
    } else guestOrderDays.set(o.guestId, [o.day]);
  }
  const byDay = <T extends { day: number }>(rows: T[]) => {
    const out = new Int32Array(D + 1);
    let k = 0;
    for (let d = 0; d < D; d++) {
      out[d] = k;
      while (k < rows.length && rows[k].day === d) k++;
    }
    out[D] = rows.length;
    return out;
  };
  return {
    ordersByDayStart,
    showsByDayStart,
    ordersByShow: perShow.map((a) => Int32Array.from(a)),
    linesByProduct: perProduct.map((a) => Int32Array.from(a)),
    showIdx: new Map(g.shows.map((s, i) => [s.id, i])),
    guestFirstDay,
    guestOrderDays,
    queueByDayStart: byDay(g.cv.queue),
    zonesByDayStart: byDay(g.cv.zones),
  };
}
