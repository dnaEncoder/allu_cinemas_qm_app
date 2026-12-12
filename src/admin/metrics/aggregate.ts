/* The aggregation pass (plan §6.5). One pass over the orders, lines, shows, CV buckets and roster
   in scope builds an accumulator per group (one grain, or two for grids). Every metric is computed
   from an accumulator, so tiles, charts and tables all read the same slice and agree. */
import { MIN_MS, weekStartOf } from "../data/calendar";
import { BASE_PRODUCTS } from "../data/entities";
import type { Dataset, OrderFact, ShowFact } from "../data/types";
import { addHist, CELLS, markDay, newAcc, type Acc } from "./acc";
import type { MetricCtx } from "./context";
import { bestSph, expectedSlots, intervalQueuePeak, intervalQueueWait, itemRateAt, showNet } from "./derived";
import type { Filters, Grain } from "./types";


const SHOW_GRAINS = new Set<Grain>(["total", "day", "week", "weekday", "show", "interval", "screen", "movie", "dayPart"]);
const TIME_GRAINS = new Set<Grain>(["total", "day", "week", "weekday", "hour", "hourOfDay"]);
const LINE_GRAINS = new Set<Grain>(["item", "category"]);

const weekKeyCache = new WeakMap<Dataset, number[]>();
function weekKeys(ds: Dataset): number[] {
  let w = weekKeyCache.get(ds);
  if (!w) {
    w = ds.days.map((_, d) => weekStartOf(ds.weekday, d));
    weekKeyCache.set(ds, w);
  }
  return w;
}

const DAYPART_I = { matinee: 0, afternoon: 1, evening: 2, night: 3 } as const;
const TIER_I = { blue: 0, gold: 1, grandeur: 2, legacy: 3 } as const;
function cellOf(o: OrderFact, sh: ShowFact): number {
  const t = o.tier ? TIER_I[o.tier] : 4;
  return (DAYPART_I[sh.dayPart] * 5 + t) * 2 + (o.channel === "app-seat" ? 1 : 0);
}

export interface AggregateOptions {
  /** Restrict to one order window (e.g. interval-only views). */
  window?: OrderFact["window"];
}

/** Hour index within a trading day (10..25) for a timestamp on day d. */
function hourOf(ds: Dataset, day: number, ms: number): number {
  return Math.floor((ms - ds.dayStart[day]) / 3_600_000);
}

export function aggregate(ctx: MetricCtx, f: Filters, by: Grain, by2?: Grain, opts?: AggregateOptions): Map<string, Acc> {
  const ds = ctx.ds;
  const out = new Map<string, Acc>();
  const wk = weekKeys(ds);
  const grains = by2 ? [by, by2] : [by];
  const showLevel = grains.every((g) => SHOW_GRAINS.has(g));
  const timeLevel = grains.every((g) => TIME_GRAINS.has(g));
  const zoneLevel = grains.includes("zone") && grains.every((g) => g === "zone" || TIME_GRAINS.has(g));
  const lineLevel = grains.some((g) => LINE_GRAINS.has(g));
  const orderLevel = !grains.includes("zone");
  const screens = f.screens.length ? new Set(f.screens) : null;
  const movies = f.movies.length ? new Set(f.movies.map((m) => m ?? "earlier")) : null;
  const channels = f.channels.length ? new Set(f.channels) : null;
  const channelScoped = channels != null && channels.size < 3;
  const promo = f.promo ?? null;
  const promoDef = promo ? ctx.discounts.find((d) => d.code === promo) : undefined;
  const live = ctx.live;
  const rateC = ctx.settings.costing.labourRateCounter;
  const rateR = ctx.settings.costing.labourRateRunner;
  const coverageFloor = ctx.settings.cvCoverageFloor;
  const healthByDay = new Map(ds.cv.health.map((h) => [h.day, h]));

  const get = (k: string) => {
    let a = out.get(k);
    if (!a) {
      a = newAcc(k);
      if (channelScoped) a.channelScoped = 1;
      out.set(k, a);
    }
    return a;
  };
  const showPass = (sh: ShowFact) => (!screens || screens.has(sh.screen)) && (!movies || movies.has(sh.movieId ?? "earlier"));

  /** Key for a non-line grain from order/show/time context. */
  const keyFor = (g: Grain, day: number, hour: number, o: OrderFact | null, sh: ShowFact | null, showIdx: number): string | null => {
    switch (g) {
      case "total":
        return "all";
      case "day":
        return String(day);
      case "week":
        return String(wk[day]);
      case "weekday":
        return String(ds.weekday[day]);
      case "hour":
        return `${day}:${hour}`;
      case "hourOfDay":
        return String(hour);
      case "show":
      case "interval":
        return showIdx >= 0 ? String(showIdx) : null;
      case "screen":
        return sh ? String(sh.screen) : null;
      case "movie":
        return sh ? (sh.movieId ?? "earlier") : null;
      case "dayPart":
        return sh ? sh.dayPart : null;
      case "channel":
        return o ? o.channel : null;
      case "tier":
        return o ? (o.tier ?? "walkup") : null;
      case "payment":
        return o ? o.payment : null;
      case "promo":
        return o ? ((live && o.day === ds.today ? live.promo[idxOf(o)] : o.promoCode) ?? "none") : null;
      default:
        return null;
    }
  };
  let curIdx = -1;
  const idxOf = (o: OrderFact) => {
    void o;
    return curIdx - (live ? live.orderFrom : 0);
  };

  const days: number[] = [];
  if (f.stackDays?.length) days.push(...f.stackDays);
  else for (let d = Math.max(0, f.from); d <= Math.min(ds.today, f.to); d++) days.push(d);
  const lastDay = f.stackDays?.length ? -1 : f.to;

  const todayStockouts = todayStockoutsFor(ctx);
  const trips = new Map<string, { acc: Acc; out: number; done: number }>();
  const sphBest = showLevel ? bestSph(ctx) : new Map<string, number>();
  const shNet = showLevel ? showNet(ctx) : new Float64Array(0);
  const perShow = by === "show" || by === "interval" || by2 === "show" || by2 === "interval";
  const capPer5 = ctx.settings.costing.counterCapacityPerStaff;

  for (const d of days) {
    const cutMin = f.stackDays?.length ? (f.cutMin ?? Infinity) : d === lastDay && f.cutMin != null ? f.cutMin : Infinity;
    const cutLive = d === ds.today ? ctx.nowMin : Infinity;
    const cut = Math.min(cutMin, cutLive);
    const cutMs = cut === Infinity ? Infinity : ds.dayStart[d] + cut * MIN_MS;

    /* ---------- orders and lines ---------- */
    if (orderLevel) {
      const a0 = ds.index.ordersByDayStart[d];
      const a1 = ds.index.ordersByDayStart[d + 1];
      for (let oi = a0; oi < a1; oi++) {
        const o = ds.orders[oi];
        if (o.placedAt > cutMs) break;
        const sh = ds.shows[o.showIdx];
        if (!showPass(sh)) continue;
        if (channels && !channels.has(o.channel)) continue;
        if (opts?.window && o.window !== opts.window) continue;
        if ((by === "interval" || by2 === "interval") && o.window !== "interval") continue;
        curIdx = oi;
        const isLive = live != null && d === ds.today;
        const li = isLive ? oi - live!.orderFrom : -1;
        const gross = isLive ? live!.gross[li] : o.gross;
        const net = isLive ? live!.net[li] : o.net;
        const discount = isLive ? live!.discount[li] : o.discount;
        const promoDisc = isLive ? live!.promoDisc[li] : o.promoDiscount;
        const voucherDisc = isLive ? live!.voucherDisc[li] : o.voucherDiscount;
        const tax = isLive ? live!.tax[li] : o.tax;
        const code = isLive ? live!.promo[li] : o.promoCode;
        const hour = hourOf(ds, d, o.placedAt);
        const cancelled = o.cancelledAt != null && o.cancelledAt <= cutMs;
        const at = (t: number | undefined) => (t != null && t <= cutMs ? t : undefined);
        const done = at(o.doneAt);
        const ready = at(o.readyAt);
        const accepted = at(o.acceptedAt);
        const outAt = at(o.outAt);
        const released = o.releasedAt;
        const startRef = released ?? o.placedAt;
        const iv = ctx.intervalOf(o.showIdx);
        const isApp = o.channel !== "walkup";

        // Order-level keys (null for line grains; resolved per line below).
        let accs: Acc[] = [];
        if (!lineLevel) {
          const k1 = keyFor(by, d, hour, o, sh, o.showIdx);
          const k2 = by2 ? keyFor(by2, d, hour, o, sh, o.showIdx) : "";
          if (k1 == null || k2 == null) continue;
          accs = [get(by2 ? `${k1}|${k2}` : k1)];
        }
        for (const a of accs) {
          markDay(a, d);
          a.placed++;
          if (o.payment === "counter" && isApp) {
            a.counterPayPlaced++;
            if (o.qrExpired && cancelled) a.qrExpired++;
          }
          if (cancelled) {
            a.cancelled++;
            continue;
          }
          a.orders++;
          a.gross += gross;
          a.net += net;
          a.discount += discount;
          a.promoDisc += promoDisc;
          a.voucherDisc += voucherDisc;
          a.pointsDisc += discount - promoDisc - voucherDisc;
          a.tax += tax;
          a.fee += o.fee;
          a.refund += o.refund;
          a.covers += o.covers;
          if (o.groupOrder) a.groupOrders++;
          if (o.voucherRewardId) a.rewardRedemptions++;
          a.pointsIssued += o.pointsEarned;
          a.pointsRedeemed += o.pointsRedeemed;
          if (isApp) {
            a.appOrders++;
            a.appNet += net;
            (a.guests ??= new Set()).add(o.guestId!);
          } else {
            a.walkupOrders++;
            a.walkupNet += net;
          }
          if (o.channel === "app-seat") {
            a.seatOrders++;
            a.seatNet += net;
          } else if (o.channel === "app-pickup") {
            a.pickupOrders++;
            a.pickupNet += net;
          }
          if (o.scheduled) a.scheduled++;
          if (o.window === "interval") {
            a.intervalOrders++;
            a.intervalNet += net;
            if (isApp) {
              a.appIntervalOrders++;
              a.queueSavedMs += intervalQueueWait(ctx, o.showIdx);
            }
            if (done != null) {
              if (done <= iv.end) a.intervalServed++;
              else a.intervalMissed++;
            } else if (cutMs !== Infinity && cutMs > iv.end) a.intervalMissed++;
          }
          if (o.late && done != null) a.late++;
          // Stage times.
          if (accepted != null) addHist(a, "accept", accepted - startRef);
          if (ready != null && accepted != null) {
            addHist(a, "prep", ready - accepted);
            a.prepCounted++;
            if (ready - accepted <= o.prepTargetMs) a.prepOnTarget++;
          }
          if (o.channel === "app-pickup") {
            if (done != null && ready != null) {
              addHist(a, "handover", done - ready);
              a.pickupDone++;
              if (done - ready > 8 * MIN_MS) a.uncollected++;
              a.nudges += o.nudges;
            }
          } else if (o.channel === "app-seat") {
            if (outAt != null && ready != null) {
              addHist(a, "handover", outAt - ready);
              addHist(a, "runnerWait", outAt - ready);
            }
            if (done != null && outAt != null) {
              addHist(a, "delivery", done - outAt);
              a.seatDone++;
              if (o.window === "interval") {
                // One trip per runner departure: busy = out to the last drop-off and back, plus the pick-up.
                const tk = `${a.key}|${o.runnerId}|${outAt}`;
                const t = trips.get(tk);
                if (!t) trips.set(tk, { acc: a, out: outAt, done });
                else if (done > t.done) t.done = done;
              }
            }
          }
          if (done != null) {
            addHist(a, "fulfil", done - startRef);
            a.handovers++;
            if (o.handoverMismatch) a.mismatches++;
            if (o.issue) {
              a.issues++;
              if (o.issue === "wrong-item") a.issueWrong++;
              else if (o.issue === "missing-item") a.issueMissing++;
              else if (o.issue === "late") a.issueLate++;
              else if (o.issue === "cold") a.issueCold++;
              else a.issueOther++;
              if (o.issueResolvedMs) addHist(a, "issueResolve", o.issueResolvedMs);
            }
            if (o.rating > 0 && isApp) {
              a.rated++;
              a.ratingSum += o.rating;
              if (o.rating <= 2) a.lowRatings++;
              const m = Math.min(20, Math.floor((done - startRef) / MIN_MS));
              a.ratingByMin ??= new Float64Array(21);
              a.ratedByMin ??= new Float64Array(21);
              a.ratingByMin[m] += o.rating;
              a.ratedByMin[m]++;
            }
          }
        }

        // Lines.
        let hasFood = false;
        let hasAttach = false;
        let orderCogs = 0;
        let costed = true;
        const ratio = gross > 0 ? net / gross : 0;
        const itemsSeen = lineLevel ? new Set<string>() : null;
        for (let k = 0; k < o.lineCount; k++) {
          const lIdx = o.lineStart + k;
          const l = ds.lines[lIdx];
          const lj = isLive ? lIdx - live!.lineFrom : -1;
          const p = isLive ? live!.lineProduct[lj] : l.productIdx;
          const qty = isLive ? live!.lineQty[lj] : l.quantity;
          if (qty <= 0) continue;
          const mask = isLive ? live!.lineMask[lj] : l.optionMask;
          const price = isLive ? live!.linePrice[lj] : l.unitPricePaid;
          const prod = ctx.catalog[p]?.product ?? BASE_PRODUCTS[p];
          const cat = prod.category;
          const unitCost = ctx.cost.costOf(p, mask);
          const lineGross = price * qty;
          const lineNet = lineGross * ratio;
          if (cat === "beverages" || cat === "desserts") hasAttach = true;
          else hasFood = true;
          if (unitCost != null) orderCogs += unitCost * qty;
          else costed = false;
          const hasSize = prod.optionGroups.some((g) => g.id === "size");
          let upsized = false;
          if (hasSize) {
            const g = prod.optionGroups.find((x) => x.id === "size")!;
            let bit = 0;
            for (const gg of prod.optionGroups) {
              if (gg === g) break;
              bit += gg.options.length;
            }
            const largeIdx = g.options.findIndex((x) => x.id === "large");
            upsized = largeIdx >= 0 && (mask & (1 << (bit + largeIdx))) !== 0;
          }
          const targets: Acc[] = [];
          if (lineLevel) {
            if (cancelled) continue;
            const lk = (g: Grain) => (g === "item" ? prod.id : g === "category" ? cat : keyFor(g, d, hour, o, sh, o.showIdx));
            const k1 = lk(by);
            const k2 = by2 ? lk(by2) : "";
            if (k1 == null || k2 == null) continue;
            const key = by2 ? `${k1}|${k2}` : k1;
            const a = get(key);
            if (a.productIdx < 0 && (by === "item" || by2 === "item")) a.productIdx = p;
            markDay(a, d);
            if (!itemsSeen!.has(key)) {
              itemsSeen!.add(key);
              a.orders++;
              a.placed++;
              if (isApp) a.appOrders++;
              // Item-grain prep time: orders this item paced (its prep time set the order's target),
              // so a fast item is not blamed for the combo it shipped with.
              const paceMs = (ctx.catalog[p]?.prepMinutes ?? -1) * MIN_MS;
              if (ready != null && accepted != null && Math.abs(o.prepTargetMs - paceMs) < 1000) {
                addHist(a, "prep", ready - accepted);
                a.prepCounted++;
                if (ready - accepted <= o.prepTargetMs) a.prepOnTarget++;
              }
            }
            a.gross += lineGross;
            a.net += lineNet;
            if (isApp) a.appNet += lineNet;
            else a.walkupNet += lineNet;
            if (o.window === "interval") a.intervalNet += lineNet;
            targets.push(a);
          } else if (!cancelled) targets.push(...accs);
          for (const a of targets) {
            a.units += qty;
            a.lineCount++;
            if (cat === "combos") a.comboNet += lineNet;
            if (hasSize) {
              a.sizeLines += qty;
              if (upsized) a.upsizeLines += qty;
            }
            if (unitCost != null) {
              a.cogs += unitCost * qty;
              a.menuValue += ctx.cost.priceOf(p, mask) * qty;
              if (o.window === "interval") a.intervalCogs += unitCost * qty;
            } else a.uncostedUnits += qty;
          }
        }
        if (!lineLevel && !cancelled) {
          for (const a of accs) {
            if (hasFood) {
              a.foodOrders++;
              if (hasAttach) a.attachOrders++;
            }
            // Discounts: redeeming vs matched baseline (Filters.promo).
            if (promo && isApp) {
              const contributionBefore = net + promoDisc - orderCogs;
              if (code === promo) {
                a.redeemOrders++;
                a.redeemNet += net;
                a.redeemGross += gross;
                a.redeemCogs += orderCogs;
                a.redeemDisc += promoDisc;
                if (o.firstAppOrder) {
                  a.redeemNewGuest++;
                  a.redeemNewContribution += net - orderCogs;
                }
                const min = promoDef?.minSpend;
                if (min && gross >= min && gross <= min + 50) a.redeemStretch++;
                const c = cellOf(o, sh);
                (a.cellRedeemN ??= new Float64Array(CELLS))[c]++;
              } else if (!code) {
                const c = cellOf(o, sh);
                (a.cellBaseN ??= new Float64Array(CELLS))[c]++;
                (a.cellBaseNet ??= new Float64Array(CELLS))[c] += net;
                (a.cellBaseContribution ??= new Float64Array(CELLS))[c] += contributionBefore;
              }
              if (promoDef && (!promoDef.intervalOnly || o.scheduled) && gross >= (promoDef.minSpend ?? 0) && d >= promoDef.startDay && (promoDef.endDay == null || d <= promoDef.endDay))
                a.eligibleOrders++;
            }
          }
          void costed;
        }
      }
    }

    /* ---------- shows (BO), sessions (APP funnel), CV funnel ---------- */
    if (showLevel) {
      const s0 = ds.index.showsByDayStart[d];
      const s1 = ds.index.showsByDayStart[d + 1];
      for (let si = s0; si < s1; si++) {
        const sh = ds.shows[si];
        if (!showPass(sh) || sh.cancelled) continue;
        const doors = sh.startAt - 30 * MIN_MS;
        if (doors > cutMs) continue;
        const frac = sh.startAt <= cutMs ? 1 : (cutMs - doors) / (30 * MIN_MS);
        const k1 = keyFor(by, d, 0, null, sh, si);
        const k2 = by2 ? keyFor(by2, d, 0, null, sh, si) : "";
        if (k1 == null || k2 == null) continue;
        const a = get(by2 ? `${k1}|${k2}` : k1);
        markDay(a, d);
        const admits = Math.round(sh.admits * frac);
        a.shows++;
        a.admits += admits;
        a.seats += sh.seats;
        a.lobbyDwellAdmits += sh.lobbyDwellMin * admits;
        const iv = ctx.intervalOf(si);
        if (frac >= 1 && sh.admits >= 40) {
          const best = sphBest.get(`${sh.filmClass}|${sh.dayPart}`);
          if (best != null) a.sphGap += Math.max(0, best - shNet[si] / sh.admits) * sh.admits;
        }
        if (perShow && iv.end <= cutMs) {
          const qp = intervalQueuePeak(ctx, si);
          if (qp != null && qp > a.queueLenPeak) a.queueLenPeak = qp;
        }
        if (iv.start <= cutMs) a.intervalMinutes += (iv.end - iv.start) / MIN_MS;
        if (iv.end <= cutMs) {
          a.peakOpenMax = Math.max(a.peakOpenMax, sh.peakOpen);
          a.peakOpenSum += sh.peakOpen;
          a.throughputMax = Math.max(a.throughputMax, sh.peakThroughput5);
          a.staffLoadMax = Math.max(a.staffLoadMax, sh.peakOpen / Math.max(1, sh.staffAtInterval));
        }
        if (frac >= 1) {
          const sess = ds.sessions[si];
          a.fnOpened += sess.opened;
          a.fnMenu += sess.viewedMenu;
          a.fnCart += sess.addedToCart;
          a.fnPay += sess.reachedPayment;
          a.fnPaid += sess.paid;
          const fn = ds.cv.funnel[si];
          a.cvPassed += fn.passed;
          a.cvApproached += fn.approached;
          a.cvJoined += fn.joined;
          a.cvReached += fn.reachedCounter;
          a.cvAbandoned += fn.abandoned;
          a.cvPurchased += fn.purchased;
        }
      }
    }

    /* ---------- labour (CFG), runner availability, stock-outs, pauses ---------- */
    if (timeLevel) {
      const expected = expectedSlots(ctx, d);
      for (let h = 10; h < 26; h++) {
        const hStart = ds.dayStart[d] + h * 3_600_000;
        if (hStart >= cutMs) break;
        const frac = Math.min(1, (cutMs - hStart) / 3_600_000);
        const k1 = keyFor(by, d, h, null, null, -1);
        const k2 = by2 ? keyFor(by2, d, h, null, null, -1) : "";
        if (k1 == null || k2 == null) continue;
        const a = get(by2 ? `${k1}|${k2}` : k1);
        markDay(a, d);
        const st = ctx.staffAt(d, h);
        a.counterHours += st.counter * frac;
        a.runnerHours += st.runners * frac;
        a.labourHours += (st.counter + st.runners) * frac;
        a.labourCost += (st.counter * rateC + st.runners * rateR) * frac;
        a.runnerCost += st.runners * rateR * frac;
        // Staff fit compares the busiest 5 minutes of the hour with what the counter can hand over in 5.
        let peak = 0;
        for (let k = (h - 10) * 12; k < (h - 9) * 12; k++) if (expected[k] > peak) peak = expected[k];
        a.counterCapacity += st.counter * capPer5;
        a.expectedOrders += peak;
      }
      // Runner hours inside interval windows (union of windows), for utilisation.
      const s0 = ds.index.showsByDayStart[d];
      const s1 = ds.index.showsByDayStart[d + 1];
      const wins: [number, number][] = [];
      for (let si = s0; si < s1; si++) {
        const iv = ctx.intervalOf(si);
        if (ds.shows[si].cancelled) continue;
        wins.push([iv.start - 10 * MIN_MS, Math.min(iv.end, cutMs)]);
      }
      wins.sort((x, y) => x[0] - y[0]);
      let curS = -1;
      let curE = -1;
      const flush = () => {
        if (curE <= curS) return;
        const h = hourOf(ds, d, curS);
        const k1 = keyFor(by, d, h, null, null, -1);
        const k2 = by2 ? keyFor(by2, d, h, null, null, -1) : "";
        if (k1 == null || k2 == null) return;
        const a = get(by2 ? `${k1}|${k2}` : k1);
        a.runnerIntervalHours += (ctx.staffAt(d, h).runners * (curE - curS)) / 3_600_000;
      };
      for (const [s, e] of wins) {
        if (s > curE) {
          flush();
          curS = s;
          curE = e;
        } else curE = Math.max(curE, e);
      }
      flush();
      // Counter "accepting" pauses.
      for (const pz of ds.pauses) {
        if (pz.day !== d) continue;
        const to = Math.min(pz.to, cutMs);
        if (to <= pz.from) continue;
        const h = hourOf(ds, d, pz.from);
        const k1 = keyFor(by, d, h, null, null, -1);
        const k2 = by2 ? keyFor(by2, d, h, null, null, -1) : "";
        if (k1 == null || k2 == null) continue;
        get(by2 ? `${k1}|${k2}` : k1).pauseMinutes += (to - pz.from) / MIN_MS;
      }
    }
    // Stock-outs (trading hours), time grains and item/category grains.
    if (timeLevel || (lineLevel && !by2)) {
      const dayFrom = ds.dayStart[d] + 10 * 3_600_000;
      const dayTo = Math.min(ds.dayStart[d] + 26 * 3_600_000, cutMs);
      const list = d === ds.today ? todayStockouts : ds.stockouts;
      for (const so of list) {
        const a0 = Math.max(so.from, dayFrom);
        const a1 = Math.min(so.to, dayTo);
        if (a1 <= a0) continue;
        const prod = ctx.catalog[so.productIdx]?.product ?? BASE_PRODUCTS[so.productIdx];
        let key: string | null;
        if (lineLevel) key = by === "item" ? prod.id : prod.category;
        else {
          const h = hourOf(ds, d, a0);
          const k1 = keyFor(by, d, h, null, null, -1);
          const k2 = by2 ? keyFor(by2, d, h, null, null, -1) : "";
          key = k1 == null || k2 == null ? null : by2 ? `${k1}|${k2}` : k1;
        }
        if (key == null) continue;
        const sa = get(key);
        sa.stockoutMinutes += (a1 - a0) / MIN_MS;
        for (let t = a0; t < a1; t += 5 * MIN_MS) sa.stockoutLoss += itemRateAt(ds, so.productIdx, ds.weekday[d], hourOf(ds, d, t)) * (Math.min(a1, t + 5 * MIN_MS) - t) / MIN_MS;
      }
    }

    /* ---------- CV (venue-wide; excluded on days below the coverage floor) ---------- */
    if (timeLevel || zoneLevel) {
      const health = healthByDay.get(d);
      const usable = !health || health.coverage >= coverageFloor;
      if (health && timeLevel && (!f.stackDays?.length || true)) {
        const k1 = keyFor(by, d, 12, null, null, -1);
        const k2 = by2 ? keyFor(by2, d, 12, null, null, -1) : "";
        if (k1 != null && k2 != null && !grains.includes("hour") && !grains.includes("hourOfDay")) {
          const a = get(by2 ? `${k1}|${k2}` : k1);
          a.cvCoverageSum += health.coverage;
          a.cvDays++;
          if (usable && cut === Infinity) {
            a.cvEntries += health.entries;
            a.cvAdmits += health.admits;
          }
        }
      }
      if (usable) {
        if (timeLevel) {
          const q0 = ds.index.queueByDayStart[d];
          const q1 = ds.index.queueByDayStart[d + 1];
          for (let qi = q0; qi < q1; qi++) {
            const q = ds.cv.queue[qi];
            if (q.t >= cut) break;
            const h = Math.floor(q.t / 60);
            const k1 = keyFor(by, d, h, null, null, -1);
            const k2 = by2 ? keyFor(by2, d, h, null, null, -1) : "";
            if (k1 == null || k2 == null) continue;
            const a = get(by2 ? `${k1}|${k2}` : k1);
            a.queueLenMinutes += q.lenMean * q.len;
            a.queueMinutes += q.len;
            if (q.lenPeak > a.queueLenPeak) a.queueLenPeak = q.lenPeak;
            a.queueJoined += q.joined;
            a.queueAbandoned += q.abandoned;
            a.queueReached += q.reachedCounter;
            // Rebuild an approximate per-party wait distribution from the bucket median and p90.
            // Waits are roughly lognormal: σ from the bucket's p90 ÷ median.
            const n = q.reachedCounter;
            const sigma = q.waitMedianSec > 0 && q.waitP90Sec > q.waitMedianSec ? Math.log(q.waitP90Sec / q.waitMedianSec) / 1.2816 : 0;
            for (let k = 0; k < n; k++) {
              const qq = (k + 0.5) / n;
              const z = 4.91 * (qq ** 0.14 - (1 - qq) ** 0.14);
              addHist(a, "queueWait", q.waitMedianSec * Math.exp(sigma * z) * 1000);
            }
          }
        }
        const z0 = ds.index.zonesByDayStart[d];
        const z1 = ds.index.zonesByDayStart[d + 1];
        for (let zi = z0; zi < z1; zi++) {
          const z = ds.cv.zones[zi];
          if (z.t >= cut) break;
          if (!zoneLevel && z.zone !== "entrance") continue;
          const h = Math.floor(z.t / 60);
          const kk = (g: Grain) => (g === "zone" ? z.zone : keyFor(g, d, h, null, null, -1));
          const k1 = kk(by);
          const k2 = by2 ? kk(by2) : "";
          if (k1 == null || k2 == null) continue;
          const a = get(by2 ? `${k1}|${k2}` : k1);
          if (z.zone === "entrance") a.footfall += z.entries;
          if (zoneLevel) {
            markDay(a, d);
            a.zoneOccMinutes += z.occupancyMean * z.len;
            a.zoneMinutes += z.len;
            if (z.occupancyPeak > a.zonePeak) a.zonePeak = z.occupancyPeak;
            if (z.occupancyMean > 0) {
              a.zoneDwellSum += z.dwellMedianSec * z.occupancyMean;
              a.zoneDwellW += z.occupancyMean;
            }
            a.zoneEntries += z.entries;
          }
        }
      }
    }
  }

  for (const t of trips.values()) t.acc.runnerBusyMs += 2 * (t.done - t.out) + 0.5 * MIN_MS;

  // Item grain: slice totals for popularity and mix share.
  if (by === "item" && !by2) {
    let units = 0;
    let net = 0;
    let margin = 0;
    let costed = 0;
    for (const a of out.values()) {
      units += a.units;
      net += a.net;
      margin += a.menuValue - a.cogs;
      costed += a.units - a.uncostedUnits;
    }
    const items = ctx.catalog.filter((c) => !c.archived).length;
    for (const a of out.values()) {
      a.sliceUnits = units;
      a.sliceNet = net;
      a.sliceItems = items;
      a.sliceMargin = margin;
      a.sliceCostedUnits = costed;
      if (a.productIdx < 0) a.productIdx = ctx.cost.productIndex.get(a.key) ?? -1;
    }
  }
  return out;
}

/** Merge every group of a map into one accumulator. */
export function totalOf(groups: Map<string, Acc>): Acc {
  const t = newAcc("all");
  for (const a of groups.values()) {
    for (const k of Object.keys(a) as (keyof Acc)[]) {
      const v = a[k];
      if (typeof v === "number" && k !== "fromDay" && k !== "toDay" && k !== "productIdx" && !k.endsWith("Max") && k !== "queueLenPeak" && k !== "zonePeak" && !k.startsWith("slice")) (t[k] as number) += v;
    }
  }
  return t;
}

/** Today's stock-outs: generated incidents, plus live unavailability from admin edits. */
function todayStockoutsFor(ctx: MetricCtx) {
  const ds = ctx.ds;
  const out = ds.stockouts.filter((s) => s.to > ds.dayStart[ds.today]);
  for (const [productIdx, spans] of ctx.liveUnavailable) for (const [from, to] of spans) out.push({ productIdx, from, to });
  return out;
}
