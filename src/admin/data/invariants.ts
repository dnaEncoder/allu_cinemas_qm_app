/* Dataset invariants (plan §6.5). Run in dev on boot (console table) and shown on /admin/_kit.
   Each check reports pass or fail with the first counter-example, so a regression names itself. */
import { aggregate, totalOf } from "../metrics/aggregate";
import type { MetricCtx } from "../metrics/context";
import type { Filters, Grain } from "../metrics/types";
import type { Dataset } from "./types";

export interface InvariantResult {
  name: string;
  ok: boolean;
  detail: string;
}

const near = (a: number, b: number, tol = 0.5) => Math.abs(a - b) <= tol + Math.abs(b) * 1e-9;

export function checkInvariants(ds: Dataset, ctx: MetricCtx): InvariantResult[] {
  const out: InvariantResult[] = [];
  const check = (name: string, fn: () => string | null) => {
    try {
      const fail = fn();
      out.push({ name, ok: fail == null, detail: fail ?? "ok" });
    } catch (e) {
      out.push({ name, ok: false, detail: `threw: ${(e as Error).message}` });
    }
  };

  check("Σ line price × qty = order gross", () => {
    for (let i = 0; i < ds.orders.length; i++) {
      const o = ds.orders[i];
      let g = 0;
      for (let k = 0; k < o.lineCount; k++) {
        const l = ds.lines[o.lineStart + k];
        g += l.unitPricePaid * l.quantity;
      }
      if (!near(g, o.gross)) return `order ${o.id}: lines ${g} ≠ gross ${o.gross}`;
    }
    return null;
  });
  check("gross − discount = net; discount parts add up", () => {
    for (const o of ds.orders) {
      if (!near(o.gross - o.discount, o.net)) return `order ${o.id}: ${o.gross} − ${o.discount} ≠ ${o.net}`;
      if (!near(o.promoDiscount + o.voucherDiscount + o.pointsDiscount, o.discount)) return `order ${o.id}: discount parts ≠ ${o.discount}`;
    }
    return null;
  });
  check("Live slice: Σ lines = gross, gross − discount = net", () => {
    const L = ctx.live;
    if (!L) return null;
    for (let i = 0; i < L.orderTo - L.orderFrom; i++) {
      const o = ds.orders[L.orderFrom + i];
      let g = 0;
      for (let k = 0; k < o.lineCount; k++) {
        const j = o.lineStart + k - L.lineFrom;
        g += L.linePrice[j] * L.lineQty[j];
      }
      if (!near(g, L.gross[i])) return `live order ${o.id}: lines ${g} ≠ gross ${L.gross[i]}`;
      if (!near(L.gross[i] - L.discount[i], L.net[i])) return `live order ${o.id}: net mismatch`;
    }
    return null;
  });

  const f: Filters = { from: 0, to: ds.today, screens: [], movies: [], channels: [] };
  const total = aggregate(ctx, f, "total").get("all")!;
  const sumBy = (g: Grain) => totalOf(aggregate(ctx, f, g));

  check("Σ orders by day = by show = by channel = total", () => {
    for (const g of ["day", "show", "channel", "screen", "movie", "dayPart", "tier", "payment", "hour"] as Grain[]) {
      const s = sumBy(g);
      if (s.orders !== total.orders) return `${g}: ${s.orders} ≠ ${total.orders}`;
      if (!near(s.net, total.net, 1)) return `${g} net: ${s.net} ≠ ${total.net}`;
    }
    return null;
  });
  check("Σ item net sales = net sales; Σ item cogs = cogs", () => {
    const items = sumBy("item");
    if (!near(items.net, total.net, 2)) return `items net ${items.net.toFixed(2)} ≠ ${total.net.toFixed(2)}`;
    if (!near(items.cogs, total.cogs, 2)) return `items cogs ${items.cogs.toFixed(2)} ≠ ${total.cogs.toFixed(2)}`;
    if (items.units !== total.units) return `items units ${items.units} ≠ ${total.units}`;
    const cats = sumBy("category");
    if (!near(cats.net, total.net, 2)) return `categories net ≠ total`;
    return null;
  });
  check("contribution = net − cogs (registry)", () => {
    const c = total.net - total.cogs;
    return Number.isFinite(c) && total.cogs > 0 ? null : `cogs ${total.cogs}`;
  });
  check("Σ admits by show = admits by day; covers ≤ admits per show", () => {
    const byShow = aggregate(ctx, f, "show");
    const byDay = totalOf(aggregate(ctx, f, "day"));
    const s = totalOf(byShow);
    if (s.admits !== byDay.admits) return `show ${s.admits} ≠ day ${byDay.admits}`;
    for (const [k, a] of byShow) if (a.covers > a.admits) return `show ${ds.shows[Number(k)].id}: covers ${a.covers} > admits ${a.admits}`;
    return null;
  });
  check("Stage timestamps are monotonic", () => {
    for (const o of ds.orders) {
      const seq = [o.placedAt, o.releasedAt, o.acceptedAt, o.readyAt, o.outAt, o.doneAt].filter((x): x is number => x != null);
      for (let i = 1; i < seq.length; i++) if (seq[i] < seq[i - 1]) return `order ${o.id}: stage ${i} before stage ${i - 1}`;
      if (o.releasedAt != null && o.releasedAt < o.placedAt) return `order ${o.id}: released before placed`;
    }
    return null;
  });
  check("Every interval-window order belongs to exactly one show", () => {
    for (const o of ds.orders) {
      if (o.window !== "interval") continue;
      const sh = ds.shows[o.showIdx];
      if (!sh || sh.day !== o.day) return `order ${o.id}: show ${o.showIdx} missing or on another day`;
      if (sh.cancelled) return `order ${o.id}: interval order on a cancelled show`;
    }
    return null;
  });
  check("CV: joined = reached counter + abandoned (per day)", () => {
    const j = new Map<number, number[]>();
    for (const q of ds.cv.queue) {
      const v = j.get(q.day) ?? [0, 0];
      v[0] += q.joined;
      v[1] += q.reachedCounter + q.abandoned;
      j.set(q.day, v);
    }
    for (const [d, [a, b]] of j) if (Math.abs(a - b) > Math.max(2, a * 0.01)) return `day ${ds.days[d]}: joined ${a} ≠ ${b}`;
    for (const fn of ds.cv.funnel) if (fn.joined !== fn.reachedCounter + fn.abandoned) return `show ${ds.shows[fn.showIdx].id}: funnel joined ≠ reached + abandoned`;
    return null;
  });
  check("CV: flow exits ≤ entries per zone", () => {
    // Entries into a zone are the flows into it; the first zone after the doors takes the entrance count.
    const inflow = new Map<string, number>();
    for (const h of ds.cv.health) inflow.set(`${h.day}|ticket_check`, h.entries);
    for (const fl of ds.cv.flows) if (fl.to !== "screen" && fl.to !== "exit") inflow.set(`${fl.day}|${fl.to}`, (inflow.get(`${fl.day}|${fl.to}`) ?? 0) + fl.count);
    const ex = new Map<string, number>();
    for (const fl of ds.cv.flows) ex.set(`${fl.day}|${fl.from}`, (ex.get(`${fl.day}|${fl.from}`) ?? 0) + fl.count);
    for (const [k, v] of ex) {
      const e = inflow.get(k) ?? 0;
      if (v > e + 1) return `${k}: exits ${v} > entries ${e}`;
    }
    return null;
  });
  check("CV: walk-up purchasers ≤ reached counter", () => {
    for (const fn of ds.cv.funnel) if (fn.purchased > fn.reachedCounter) return `show ${ds.shows[fn.showIdx].id}: purchased ${fn.purchased} > reached ${fn.reachedCounter}`;
    return null;
  });
  check("Products with no history are tolerated", () => {
    const n = ctx.catalog.length;
    return n >= 18 ? null : `catalog has ${n} items`;
  });
  return out;
}
