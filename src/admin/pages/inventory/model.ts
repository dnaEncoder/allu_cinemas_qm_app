/* Inventory preview model (plan §4.12). Nothing here is counted: stock is projected from the same
   sales and recipes every other page reads, so Inventory agrees with Recipes and Sales.

     on hand = seeded opening stock (per ingredient, from the dataset seed)
             + scheduled deliveries (each supplier's delivery days, order-up-to policy)
             − theoretical usage (recipe qty × units sold, wastage included)

   Usage comes from forEachOrder (live overlay included) and ctx.cost.breakdown, so an ingredient
   cost or recipe edit moves stock value, wastage and usage here in the same tick. A long dataset
   stock-out (Chicken Hot Dog, unavailable for the last 3 days) is explained by its key ingredient
   running out: the last delivery before it came in short, so the buns hit zero the night before. */
import { selectionsFromMask } from "../../data/entities";
import { DAY_MS, MIN_MS } from "../../data/calendar";
import { hashString, streamFor } from "../../data/rng";
import type { Ingredient } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import { forEachOrder } from "../menu/common";

/** Days of history simulated (sparklines and the depletion chart show the last 14). */
const SIM_DAYS = 42;
/** Window for averages, usage and purchases. */
export const AVG_DAYS = 28;
export const HISTORY_DAYS = 14;
export const PROJECT_DAYS = 7;
/** Deliveries this many days ahead already have a purchase order (confirmed). */
const CONFIRMED_AHEAD = 2;

/** The ingredient that explains a long product stock-out (narrative; falls back to the first unique base line). */
const STOCKOUT_CAUSE: Record<string, string> = { "chicken-hot-dog": "hotdog-bun" };

const PERISHABLE = new Set(["milk", "lime", "vanilla-ice-cream", "kulfi", "veg-puff", "chicken-puff", "brownie", "hotdog-bun", "cheese-sauce", "salsa"]);
const IN_HOUSE = "In-house";

export type StockStatus = "out" | "reorder" | "low" | "ok";

export interface Delivery {
  day: number;
  supplier: string;
  ingredientId: string;
  qty: number;
  value: number;
  /** Ordered qty when the delivery came in short. */
  ordered?: number;
  kind: "delivered" | "short" | "confirmed" | "planned";
}

export interface StockRow {
  ing: Ingredient;
  supplier: string;
  onHand: number;
  par: number;
  reorder: number;
  /** Order-up-to level (bullet max). */
  max: number;
  /** Mean daily usage over the next 7 days (weekday profile), units. */
  dailyUse: number;
  /** Days of cover at the forward pace (null when unused). */
  cover: number | null;
  status: StockStatus;
  /** End-of-day stock for the last HISTORY_DAYS days, today = now. */
  history: number[];
  /** Today, then end of each projected day (PROJECT_DAYS). */
  projection: number[];
  /** Day the projection first crosses the reorder point / hits zero (day index, may be > today). */
  reorderDay: number | null;
  outDay: number | null;
  value: number;
  /** Units used and bought over the last AVG_DAYS days (complete days). */
  used28: number;
  bought28: number;
  waste28Value: number;
  used28Value: number;
  bought28Value: number;
  /** Suggested order (units): the next slot without a purchase order, sized to its cycle. */
  suggest: number;
  planned: Delivery | null;
  nextDelivery: Delivery | null;
  usedIn: string[];
  /** Product made unavailable because this ran out. */
  outProduct: string | null;
  deliveryDays: number[];
  /** Prepped in-house daily (no supplier deliveries). */
  inHouse: boolean;
}

export interface InventoryModel {
  rows: StockRow[];
  deliveries: Delivery[];
  counts: { day: number; label: string; detail: string; done: boolean }[];
  /** Day index → ms (extends past today for projections). */
  dayT: (day: number) => number;
  today: number;
  /** Totals per day (last HISTORY_DAYS) for KPI sparklines. */
  valueSeries: number[];
  belowParSeries: number[];
  wasteSeries: number[];
  totals: { value: number; belowPar: number; coverMedian: number | null; wastePct: number | null; used28Value: number; bought28Value: number };
}

/* ---------------- units ---------------- */

export function unitLabel(u: Ingredient["unit"]): string {
  return u === "g" ? "kg" : u === "ml" ? "L" : "pcs";
}

/** Stock quantity in a readable unit: 42.5 kg, 3.2 L, 40 pcs. */
export function qty(v: number, u: Ingredient["unit"], opts?: { unit?: boolean }): string {
  const showUnit = opts?.unit !== false;
  if (u === "each") return `${Math.round(v).toLocaleString("en-IN")}${showUnit ? " pcs" : ""}`;
  const big = v / 1000;
  const s = Math.abs(big) >= 100 ? Math.round(big).toLocaleString("en-IN") : big.toFixed(1);
  return `${s}${showUnit ? (u === "g" ? " kg" : " L") : ""}`;
}

function packOf(ing: Ingredient, daily: number): number {
  if (ing.unit === "each") return daily >= 40 ? 12 : daily >= 8 ? 6 : 1;
  return daily >= 4000 ? 1000 : daily >= 600 ? 500 : 100;
}
const roundUp = (v: number, step: number) => Math.max(step, Math.ceil(v / step) * step);

/* ---------------- suppliers ---------------- */

/** Delivery weekdays per supplier (0 = Sunday), seeded and stable for a seed. */
function deliveryDays(supplier: string, seed: number, perishable: boolean): number[] {
  if (supplier === IN_HOUSE) return [0, 1, 2, 3, 4, 5, 6];
  const r = streamFor(seed, "inventory", `supplier:${supplier}`);
  const three = [
    [1, 3, 5],
    [2, 4, 6],
    [1, 4, 6],
  ];
  const two = [
    [1, 4],
    [2, 5],
    [3, 6],
  ];
  return perishable ? r.pick(three) : r.pick(two);
}

/* ---------------- build ---------------- */

export function buildInventory(ctx: MetricCtx, ingredients: Ingredient[]): InventoryModel {
  const ds = ctx.ds;
  const today = ds.today;
  const d0 = Math.max(0, today - (SIM_DAYS - 1));
  const nDays = today - d0 + 1;
  const ingIdx = new Map(ingredients.map((g, i) => [g.id, i]));
  const nIng = ingredients.length;

  // Usage per ingredient per day (wastage included) and the wastage share of it.
  const use = Array.from({ length: nIng }, () => new Float64Array(nDays));
  const waste = Array.from({ length: nIng }, () => new Float64Array(nDays));
  const perUnit = new Map<string, [number, number, number][]>(); // `${pi}:${mask}` → [ingIdx, qty incl. wastage, wastage qty]
  const linesFor = (pi: number, mask: number) => {
    const key = `${pi}:${mask}`;
    let hit = perUnit.get(key);
    if (hit) return hit;
    hit = [];
    const item = ctx.catalog[pi];
    const b = item ? ctx.cost.breakdown(item.product.id, selectionsFromMask(item.product, mask)) : null;
    if (b) {
      const acc = new Map<number, [number, number]>();
      for (const l of b.lines) {
        const gi = ingIdx.get(l.ingredientId);
        if (gi == null) continue;
        const base = l.qty * l.unitCost;
        const factor = base > 0 ? l.cost / base : 1;
        const cur = acc.get(gi) ?? [0, 0];
        cur[0] += l.qty * factor;
        cur[1] += l.qty * (factor - 1);
        acc.set(gi, cur);
      }
      for (const [gi, [q, w]] of acc) hit.push([gi, q, w]);
    }
    perUnit.set(key, hit);
    return hit;
  };

  forEachOrder(ctx, { from: d0, to: today, screens: [], movies: [], channels: [] }, (v) => {
    const di = v.o.day - d0;
    for (const l of v.lines) {
      if (!l.qty) continue;
      for (const [gi, q, w] of linesFor(l.productIdx, l.mask)) {
        use[gi][di] += q * l.qty;
        waste[gi][di] += w * l.qty;
      }
    }
  });

  // Long stock-outs still running now → the ingredient that caused each.
  const causes = new Map<number, { productId: string; productName: string; fromDay: number }>();
  for (const s of ds.stockouts) {
    if (s.to - s.from < 24 * 60 * MIN_MS || s.from > ctx.now || s.to < ctx.now) continue;
    const item = ctx.catalog[s.productIdx];
    if (!item) continue;
    const pid = item.product.id;
    let causeId: string | undefined = STOCKOUT_CAUSE[pid];
    if (!causeId) {
      const b = ctx.cost.breakdown(pid);
      causeId = b?.lines.find((l) => ctx.cost.usedIn(l.ingredientId).length === 1)?.ingredientId;
    }
    const gi = causeId != null ? ingIdx.get(causeId) : undefined;
    if (gi == null) continue;
    let fromDay = today;
    for (let d = 0; d <= today; d++) if (ds.dayStart[d] <= s.from) fromDay = d;
    causes.set(gi, { productId: pid, productName: item.product.name, fromDay });
  }

  const dayT = (day: number) => (day <= today ? ds.dayStart[day] : ds.dayStart[today] + (day - today) * DAY_MS);
  const weekdayOf = (day: number) => (day <= today ? ds.weekday[day] : (ds.weekday[today] + (day - today)) % 7);
  const fracOfToday = Math.min(1, Math.max(0, (ctx.nowMin - 10 * 60) / (16 * 60)));

  const deliveries: Delivery[] = [];
  const rows: StockRow[] = [];
  const valueSeries = new Array(HISTORY_DAYS).fill(0);
  const belowParSeries = new Array(HISTORY_DAYS).fill(0);
  const wasteSeries = new Array(HISTORY_DAYS).fill(0);

  ingredients.forEach((ing, gi) => {
    const cause = causes.get(gi) ?? null;
    const u = use[gi];
    // Averages over complete days before any running stock-out (usage there is zero by construction).
    const avgEnd = cause ? cause.fromDay - 1 : today - 1;
    const avgStart = avgEnd - AVG_DAYS + 1;
    const wdSum = new Array(7).fill(0);
    const wdN = new Array(7).fill(0);
    let sum = 0;
    let n = 0;
    for (let d = Math.max(d0, avgStart); d <= avgEnd; d++) {
      wdSum[ds.weekday[d]] += u[d - d0];
      wdN[ds.weekday[d]] += 1;
      sum += u[d - d0];
      n += 1;
    }
    const avg = n ? sum / n : 0;
    const wdAvg = wdSum.map((s, w) => (wdN[w] ? s / wdN[w] : avg));
    const perishable = PERISHABLE.has(ing.id);
    const inHouse = ing.supplier === IN_HOUSE;
    const pack = packOf(ing, avg);
    const reorder = avg > 0 ? roundUp(avg * (inHouse ? 0.75 : perishable ? 1.25 : 2), pack) : 0;
    const days = deliveryDays(ing.supplier, ds.seed, perishable || inHouse);
    // Par: the reorder point plus a fifth of a typical delivery cycle's usage (the floor a shift should open above).
    const cycleDays = 7 / days.length;
    // Periodic review: each delivery brings stock up to what the cycle until the next delivery
    // needs (weekday pace, +10%) plus the reorder point as safety stock.
    const levelFor = (wd: number) => {
      let need = 0;
      for (let k = 0; k < 7; k++) {
        if (k > 0 && days.includes((wd + k) % 7)) break;
        need += wdAvg[(wd + k) % 7];
      }
      return avg > 0 ? roundUp(need * 1.1 + reorder, pack) : 0;
    };
    const max = Math.max(0, ...days.map(levelFor));
    const par = avg > 0 ? roundUp(reorder + avg * cycleDays * 0.2, pack) : 0;
    const rng = streamFor(ds.seed, "inventory", `open:${ing.id}`);

    // History: deliveries arrive before trading; the day's usage then draws stock down.
    let stock = avg > 0 ? roundUp(Math.max(par, levelFor(ds.weekday[d0])) * rng.range(0.9, 1.2), pack) : rng.int(0, 3) * pack;
    const eod = new Float64Array(nDays);
    const delivered = new Float64Array(nDays);
    // A running stock-out: the last delivery before it came in short so stock hits zero the night before.
    let shortDay = -1;
    if (cause) {
      for (let d = cause.fromDay - 1; d >= Math.max(d0 + 7, cause.fromDay - 6); d--) if (days.includes(ds.weekday[d])) {
        shortDay = d;
        break;
      }
    }
    for (let d = d0; d <= today; d++) {
      const di = d - d0;
      const isDelivery = days.includes(ds.weekday[d]) && avg > 0;
      if (cause && d >= cause.fromDay) {
        // Supplier back-ordered: nothing arrives while the item is out.
        if (isDelivery) deliveries.push({ day: d, supplier: ing.supplier, ingredientId: ing.id, qty: 0, value: 0, ordered: levelFor(ds.weekday[d]), kind: "short" });
      } else if (cause && d === shortDay) {
        let need = 0;
        for (let k = d; k < cause.fromDay; k++) need += u[k - d0];
        const ordered = roundUp(levelFor(ds.weekday[d]) - stock, pack);
        const got = Math.max(0, Math.min(ordered, need - stock));
        stock += got;
        delivered[di] = got;
        deliveries.push({ day: d, supplier: ing.supplier, ingredientId: ing.id, qty: got, value: got * ing.unitCost, ordered, kind: "short" });
      } else if (cause && d > shortDay && shortDay >= 0) {
        // No delivery between the short one and the stock-out.
      } else if (isDelivery && stock < levelFor(ds.weekday[d]) - pack / 2) {
        const q = roundUp(levelFor(ds.weekday[d]) - stock, pack);
        stock += q;
        delivered[di] = q;
        if (!inHouse) deliveries.push({ day: d, supplier: ing.supplier, ingredientId: ing.id, qty: q, value: q * ing.unitCost, kind: "delivered" });
      }
      stock = Math.max(0, stock - u[di]);
      if (cause && d === cause.fromDay - 1) stock = 0;
      eod[di] = stock;
    }
    const onHand = cause ? 0 : stock;

    // Projection: the rest of today at the weekday pace, then whole days, confirmed deliveries only.
    const projection: number[] = [onHand];
    let p = Math.max(0, onHand - Math.max(0, wdAvg[weekdayOf(today)] * (1 - fracOfToday)));
    let nextDelivery: Delivery | null = null;
    let plannedSeen = false;
    let reorderDay: number | null = onHand < reorder ? today : null;
    let outDay: number | null = onHand <= 0 && avg > 0 ? today : null;
    for (let d = today + 1; d <= today + PROJECT_DAYS; d++) {
      const wd = weekdayOf(d);
      if (inHouse && avg > 0 && p < levelFor(wd) - pack / 2) {
        // Prepped in-house every morning: always back to its level.
        p += roundUp(levelFor(wd) - p, pack);
      } else if (days.includes(wd) && avg > 0 && !plannedSeen && (p < levelFor(wd) - pack / 2 || cause)) {
        const q = roundUp(levelFor(wd) - p, pack);
        const confirmed = d - today <= CONFIRMED_AHEAD;
        const dv: Delivery = { day: d, supplier: ing.supplier, ingredientId: ing.id, qty: q, value: q * ing.unitCost, kind: confirmed ? "confirmed" : "planned" };
        deliveries.push(dv);
        if (!nextDelivery) nextDelivery = dv;
        if (confirmed) p += q;
        // Only the next unordered slot is listed; later ones depend on that order.
        else plannedSeen = true;
      }
      p = Math.max(0, p - wdAvg[wd]);
      if (reorderDay == null && p < reorder) reorderDay = d;
      if (outDay == null && p <= 0 && avg > 0) outDay = d;
      projection.push(p);
    }

    const fwd = Array.from({ length: PROJECT_DAYS }, (_, k) => wdAvg[weekdayOf(today + 1 + k)]);
    const dailyUse = fwd.reduce((a, b) => a + b, 0) / PROJECT_DAYS;
    const cover = dailyUse > 0 ? onHand / dailyUse : null;
    // In-house prep is topped up every morning, so tonight's level under par is normal, not a reorder.
    const status: StockStatus = avg > 0 && onHand <= 0 ? "out" : inHouse ? "ok" : onHand < reorder ? "reorder" : onHand < par ? "low" : "ok";

    // Usage and purchases over the last AVG_DAYS complete days.
    let used28 = 0;
    let bought28 = 0;
    let waste28 = 0;
    for (let d = Math.max(d0, today - AVG_DAYS); d <= today - 1; d++) {
      used28 += u[d - d0];
      bought28 += delivered[d - d0];
      waste28 += waste[gi][d - d0];
    }

    const history: number[] = [];
    for (let k = HISTORY_DAYS - 1; k >= 1; k--) history.push(eod[today - k - d0] ?? 0);
    history.push(onHand);
    history.forEach((h, i) => {
      valueSeries[i] += h * ing.unitCost;
      if (avg > 0 && (h <= 0 || (!inHouse && h < par))) belowParSeries[i] += 1;
    });
    for (let k = 0; k < HISTORY_DAYS; k++) {
      const d = today - (HISTORY_DAYS - 1) + k;
      wasteSeries[k] += waste[gi][d - d0] * ing.unitCost;
    }

    const planned = deliveries.find((x) => x.ingredientId === ing.id && x.kind === "planned") ?? null;
    rows.push({
      ing,
      supplier: ing.supplier,
      onHand,
      par,
      reorder,
      max,
      dailyUse,
      cover,
      status: avg > 0 ? status : "ok",
      history,
      projection,
      reorderDay,
      outDay,
      value: onHand * ing.unitCost,
      used28,
      bought28,
      waste28Value: waste28 * ing.unitCost,
      used28Value: used28 * ing.unitCost,
      bought28Value: bought28 * ing.unitCost,
      suggest: planned?.qty ?? 0,
      planned,
      nextDelivery,
      usedIn: ctx.cost.usedIn(ing.id),
      outProduct: cause?.productName ?? null,
      deliveryDays: days,
      inHouse,
    });
  });

  // Usage-weighted daily wastage share per day: value wasted ÷ value used.
  const usedValueSeries = new Array(HISTORY_DAYS).fill(0);
  for (let k = 0; k < HISTORY_DAYS; k++) {
    const d = today - (HISTORY_DAYS - 1) + k;
    ingredients.forEach((ing, gi) => (usedValueSeries[k] += use[gi][d - d0] * ing.unitCost));
  }
  const wastePctSeries = wasteSeries.map((w, k) => (usedValueSeries[k] > 0 ? w / usedValueSeries[k] : 0));

  const used = rows.filter((r) => r.dailyUse > 0);
  const covers = used.map((r) => r.cover ?? 0).sort((a, b) => a - b);
  const coverMedian = covers.length ? (covers.length % 2 ? covers[(covers.length - 1) / 2] : (covers[covers.length / 2 - 1] + covers[covers.length / 2]) / 2) : null;
  const used28Value = rows.reduce((s, r) => s + r.used28Value, 0);
  const waste28Value = rows.reduce((s, r) => s + r.waste28Value, 0);

  // Counts: a full count every Monday before opening, perishables spot counts Wed / Fri / Sun.
  const counts: InventoryModel["counts"] = [];
  const perishableN = rows.filter((r) => PERISHABLE.has(r.ing.id)).length;
  for (let d = today - 2; d <= today + 6; d++) {
    const wd = weekdayOf(d);
    const done = d < today || (d === today && ctx.nowMin > 9 * 60);
    if (wd === 1) counts.push({ day: d, label: "Full stock count", detail: `${rows.length} ingredients · 7:00 AM before opening`, done });
    else if (wd === 3 || wd === 5 || wd === 0) counts.push({ day: d, label: "Perishables spot count", detail: `${perishableN} items · 9:00 AM`, done });
  }

  deliveries.sort((a, b) => a.day - b.day || a.supplier.localeCompare(b.supplier));

  return {
    rows,
    deliveries,
    counts,
    dayT,
    today,
    valueSeries,
    belowParSeries,
    wasteSeries: wastePctSeries,
    totals: {
      value: rows.reduce((s, r) => s + r.value, 0),
      belowPar: rows.filter((r) => r.status !== "ok").length,
      coverMedian,
      wastePct: used28Value > 0 ? waste28Value / used28Value : null,
      used28Value,
      bought28Value: rows.reduce((s, r) => s + r.bought28Value, 0),
    },
  };
}

/** Stable id for supplier lanes. */
export function supplierKey(s: string): string {
  return String(hashString(s));
}
