/* The metric dictionary as code (plan §3, §6.5). Every metric in §3 is one entry here; tiles, tooltips,
   Explore pickers and alerts read from this list, so the dictionary and the product cannot drift.
   Percentages are fractions (0.934), durations are milliseconds, money is whole rupees. */
import { RUNNERS } from "../data/entities";
import type { SourceId } from "../data/types";
import { histCount, quantile, type Acc } from "./acc";
import type { MetricCtx } from "./context";
import { waitToReorder, guestTable } from "./derived";
import * as F from "./format";
import type { FormatOpts, Grain, MetricDef, MetricGroup, MetricKind, MetricUnit } from "./types";

/* ---------------- grain sets ---------------- */

const TIME: Grain[] = ["total", "day", "week", "hour", "hourOfDay", "weekday"];
const SHOWG: Grain[] = ["total", "day", "week", "weekday", "show", "interval", "screen", "movie", "dayPart"];
const ORDER: Grain[] = [...TIME, "show", "interval", "screen", "movie", "dayPart", "channel", "tier", "payment", "promo"];
const SALES: Grain[] = [...ORDER, "item", "category"];
const ITEM: Grain[] = ["item", "category", "total"];
const CVT: Grain[] = TIME;
const DAYS: Grain[] = ["total", "day", "week", "weekday"];

const GRAIN_LABEL: Record<Grain, string> = {
  total: "Total",
  day: "Day",
  week: "Week",
  hour: "Hour",
  hourOfDay: "Hour of day",
  weekday: "Weekday",
  show: "Show",
  interval: "Interval",
  screen: "Screen",
  movie: "Film",
  channel: "Channel",
  dayPart: "Day-part",
  item: "Item",
  category: "Category",
  tier: "Tier",
  payment: "Payment",
  promo: "Promo code",
  zone: "Zone",
};
export function grainLabel(g: Grain): string {
  return GRAIN_LABEL[g];
}

/* ---------------- formats ---------------- */

const fmt: Record<string, (v: number, o?: FormatOpts) => string> = {
  inr: (v, o) => (o?.compact ? F.inrCompact(v, o) : F.inr(v, o)),
  inrWhole: (v, o) => F.inr(v, o),
  inr1: (v, o) => F.inr1(v, o),
  inr2: (v, o) => F.inr2(v, o),
  pct: (v, o) => F.pct(v, 0, o),
  pct1: (v, o) => F.pct(v, 1, o),
  pct2: (v, o) => F.pct(v, 2, o),
  count: (v, o) => (o?.compact ? F.countCompact(v) : F.count(v, o)),
  dec1: (v, o) => F.dec1(v, o),
  dec2: (v, o) => F.dec2(v, o),
  dur: (v, o) => F.mss(v, o),
  rating: (v, o) => F.rating(v, o),
  ratio: (v, o) => F.ratio(v, 2, o),
  ratio1: (v, o) => F.ratio(v, 1, o),
  perMin: (v) => F.inrPerMin(v),
  perHour: (v) => F.inrPerHour(v),
  hours: (v) => F.hours(v),
  hmm: (v) => F.hmm(v),
  minutes: (v) => F.minutesLabel(v),
  days: (v) => F.days(v),
  stars: (v) => `${v >= 0 ? "+" : F.MINUS}${Math.abs(v).toFixed(2)} ★/min`,
  ppDiff: (v) => F.pp(v),
  meClass: (v) => meClassLabel(v),
};

/* ---------------- helpers ---------------- */

const div = (a: number, b: number): number | null => (b > 0 ? a / b : null);
const med = (k: Parameters<typeof quantile>[1], q = 0.5) => (a: Acc) => (histCount(a, k) >= 3 ? quantile(a, k, q) : null);
const contribution = (a: Acc) => a.net - a.cogs;
const nDays = (a: Acc) => a.days?.size ?? 0;

const ME_LABELS = ["Star", "Plowhorse", "Puzzle", "Dog"] as const;
export type MeClass = (typeof ME_LABELS)[number];
export function meClassLabel(code: number): MeClass {
  return ME_LABELS[Math.max(0, Math.min(3, Math.round(code)))];
}

/** Item grain helpers: the catalog row behind an accumulator (item grain only). */
function itemOf(a: Acc, ctx: MetricCtx) {
  return a.productIdx >= 0 ? ctx.catalog[a.productIdx] : undefined;
}

interface Spec {
  id: string;
  name: string;
  short?: string;
  group: MetricGroup;
  definition: string;
  formula: string;
  sources: SourceId[];
  unit: MetricUnit;
  format: keyof typeof fmt;
  direction: MetricDef["direction"];
  epsilon?: number;
  additive?: boolean;
  grains: Grain[];
  kind?: MetricKind;
  compute?: MetricDef["compute"];
  target?: MetricDef["target"];
  appears: string[];
  split?: MetricDef["split"];
  relation?: MetricDef["relation"];
  appOnly?: boolean;
  perHead?: boolean;
  venueWide?: boolean;
  grainNote?: string;
  estimate?: boolean;
}
function m(s: Spec): MetricDef {
  return { ...s, format: fmt[s.format], additive: s.additive ?? false, kind: s.kind ?? "scalar" };
}

const PCT_EPS = 0.002;
/** Share of abandoning parties that would have bought (walk-up strike among parties who reached the counter). */
const LOST_STRIKE = 0.85;

/* ---------------- the dictionary ---------------- */

export const METRICS: MetricDef[] = [
  /* 3.1 Sales */
  m({ id: "net_sales", name: "Net sales", group: "Sales", definition: "Item revenue after discounts, before GST and the seat-delivery fee.", formula: "Σ item revenue − discounts", sources: ["APP", "CTR"], unit: "inr", format: "inr", direction: "up", epsilon: 1, additive: true, grains: SALES, compute: (a) => a.net, appears: ["Overview", "Sales", "Explore"] }),
  m({ id: "gross_sales", name: "Gross sales", group: "Sales", definition: "List price × quantity, before discounts.", formula: "Σ price × qty", sources: ["APP", "CTR"], unit: "inr", format: "inr", direction: "up", epsilon: 1, additive: true, grains: SALES, compute: (a) => a.gross, appears: ["Sales"] }),
  m({ id: "discount_value", name: "Discounts given", short: "Discounts", group: "Sales", definition: "Promo, voucher and points value taken off orders.", formula: "Σ promo + voucher + points", sources: ["APP", "CTR"], unit: "inr", format: "inr", direction: "neutral", epsilon: 1, additive: true, grains: ORDER, compute: (a) => a.discount, appears: ["Sales", "Discounts"] }),
  m({ id: "discount_rate", name: "Discount rate", group: "Sales", definition: "Share of gross sales given back as discounts.", formula: "discount_value ÷ gross_sales", sources: ["APP", "CTR"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.discount, a.gross), appears: ["Sales", "Discounts"] }),
  m({ id: "tax", name: "GST collected", short: "GST", group: "Sales", definition: "GST at 5% on net item sales.", formula: "5% × net_sales", sources: ["APP", "CTR"], unit: "inr", format: "inr", direction: "neutral", epsilon: 1, additive: true, grains: ORDER, compute: (a) => a.tax, appears: ["Sales"] }),
  m({ id: "delivery_fees", name: "Seat-delivery fees", short: "Fees", group: "Sales", definition: "₹30 seat-delivery fees actually charged.", formula: "Σ fees charged", sources: ["APP"], unit: "inr", format: "inr", direction: "up", epsilon: 1, additive: true, grains: ORDER, compute: (a) => a.fee, appears: ["Sales", "Operations"], appOnly: true }),
  m({ id: "orders", name: "Orders", group: "Sales", definition: "Paid orders that were not cancelled.", formula: "count(paid, not cancelled)", sources: ["APP", "CTR"], unit: "count", format: "count", direction: "up", epsilon: 0.5, additive: true, grains: SALES, compute: (a) => a.orders, appears: ["everywhere"] }),
  m({ id: "units", name: "Units sold", short: "Units", group: "Sales", definition: "Items sold, counting quantity.", formula: "Σ line quantity", sources: ["APP", "CTR"], unit: "count", format: "count", direction: "up", epsilon: 0.5, additive: true, grains: SALES, compute: (a) => a.units, appears: ["Sales", "Menu"] }),
  m({ id: "aov", name: "Average order value", short: "AOV", group: "Sales", definition: "Net sales per order.", formula: "net_sales ÷ orders", sources: ["APP", "CTR"], unit: "inr", format: "inrWhole", direction: "up", epsilon: 1, grains: ORDER, compute: (a) => div(a.net, a.orders), appears: ["Overview", "Sales"] }),
  m({ id: "items_per_order", name: "Items per order", short: "Items/order", group: "Sales", definition: "Units sold per order.", formula: "units ÷ orders", sources: ["APP", "CTR"], unit: "decimal", format: "dec1", direction: "up", epsilon: 0.02, grains: ORDER, compute: (a) => div(a.units, a.orders), appears: ["Sales"] }),
  m({ id: "attach_rate", name: "Attach rate", group: "Sales", definition: "Food orders that also carried a beverage or dessert.", formula: "orders with food + (beverage or dessert) ÷ orders with food", sources: ["APP", "CTR"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.attachOrders, a.foodOrders), appears: ["Sales", "Menu"] }),
  m({ id: "combo_share", name: "Combo share", group: "Sales", definition: "Share of net sales from combos.", formula: "combo revenue ÷ net_sales", sources: ["APP", "CTR"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.comboNet, a.net), appears: ["Sales"] }),
  m({ id: "upsize_rate", name: "Upsize rate", group: "Sales", definition: "Lines with a size option where a larger-than-default size was chosen.", formula: "upsized lines ÷ lines with a size option", sources: ["APP", "CTR"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: SALES, compute: (a) => div(a.upsizeLines, a.sizeLines), appears: ["Sales", "Menu"] }),
  m({ id: "app_share", name: "App share of sales", short: "App share", group: "Sales", definition: "Share of net sales placed in the guest app (seat delivery and pickup).", formula: "app net sales ÷ net_sales", sources: ["APP", "CTR"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: SALES, compute: (a) => div(a.appNet, a.net), appears: ["Overview", "Sales"] }),
  m({ id: "seat_share", name: "Seat-delivery share", short: "Seat share", group: "Sales", definition: "App orders delivered to the seat.", formula: "seat-delivery orders ÷ app orders", sources: ["APP"], unit: "pct", format: "pct", direction: "neutral", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.seatOrders, a.appOrders), appears: ["Sales", "Operations"], appOnly: true }),
  m({ id: "preorder_share", name: "Interval pre-order share", short: "Pre-order share", group: "Sales", definition: "Interval orders that were scheduled in advance rather than placed in the rush.", formula: "orders scheduled for the interval ÷ interval-window orders", sources: ["APP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.scheduled, a.intervalOrders), appears: ["Overview", "Operations", "Explore"] }),
  m({ id: "cancel_rate", name: "Cancellation rate", short: "Cancellations", group: "Sales", definition: "Placed orders that were cancelled.", formula: "cancelled ÷ placed", sources: ["APP", "CTR"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.cancelled, a.placed), appears: ["Sales", "Operations"] }),
  m({ id: "refund_value", name: "Refunds", group: "Sales", definition: "Amounts refunded to guests.", formula: "Σ refunds", sources: ["CTR"], unit: "inr", format: "inr", direction: "down", epsilon: 1, additive: true, grains: ORDER, compute: (a) => a.refund, appears: ["Sales"] }),
  m({ id: "sales_vs_target", name: "Sales vs target", group: "Sales", definition: "Net sales against the monthly target, pro-rated to the days in range.", formula: "net_sales ÷ (monthly target × days ÷ 30.4)", sources: ["APP", "CTR", "CFG"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: DAYS, compute: (a, c) => div(a.net, (c.settings.targets.monthlyNetSales * nDays(a)) / 30.4), target: () => 1, appears: ["Overview"] }),

  /* 3.2 Per-head and conversion */
  m({ id: "admits", name: "Admits", group: "Per-head", definition: "Tickets scanned for shows in scope.", formula: "Σ admits", sources: ["BO"], unit: "count", format: "count", direction: "up", epsilon: 0.5, additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.admits : null), appears: ["Overview", "Sales", "Shows"], grainNote: "Admits belong to shows, so they can't be split by channel, item or tier." }),
  m({ id: "occupancy", name: "Occupancy", group: "Per-head", definition: "Seats filled.", formula: "admits ÷ seats offered", sources: ["BO"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: SHOWG, compute: (a) => div(a.admits, a.seats), appears: ["Shows", "Explore"] }),
  m({ perHead: true, id: "sph", name: "Spend per head", short: "SPH", group: "Per-head", definition: "Concession net sales per admitted guest.", formula: "net_sales ÷ admits", sources: ["APP", "CTR", "BO"], unit: "inr", format: "inrWhole", direction: "up", epsilon: 0.5, grains: SHOWG, compute: (a) => div(a.net, a.admits), target: (s) => s.targets.sph, appears: ["Overview", "Sales", "Explore"], grainNote: "SPH needs admits, which belong to shows." }),
  m({ perHead: true, id: "strike_rate", name: "Strike rate", group: "Per-head", definition: "Admitted guests covered by an order (Σ min(serves, party) per order).", formula: "guests covered ÷ admits", sources: ["APP", "CTR", "BO"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: SHOWG, compute: (a) => div(a.covers, a.admits), appears: ["Overview", "Sales", "Footfall"] }),
  m({ perHead: true, id: "txn_per_100", name: "Orders per 100 admits", short: "Orders/100", group: "Per-head", definition: "Orders for every hundred admits.", formula: "orders ÷ admits × 100", sources: ["APP", "CTR", "BO"], unit: "decimal", format: "dec1", direction: "up", epsilon: 0.1, grains: SHOWG, compute: (a) => (a.admits ? (a.orders / a.admits) * 100 : null), appears: ["Sales", "Explore"] }),
  m({ perHead: true, id: "contribution_per_head", name: "Contribution per head", short: "Contribution/head", group: "Per-head", definition: "Contribution (net sales − cost of goods at today's recipes) per admit.", formula: "contribution ÷ admits", sources: ["APP", "CTR", "BO", "RCP"], unit: "inr", format: "inr1", direction: "up", epsilon: 0.1, grains: SHOWG, compute: (a) => div(contribution(a), a.admits), appears: ["Overview", "Recipes"] }),
  m({ perHead: true, id: "sph_by_daypart", name: "SPH by day-part", group: "Per-head", definition: "Spend per head split by show start: matinee, afternoon, evening, night.", formula: "sph by dayPart", sources: ["APP", "CTR", "BO"], unit: "inr", format: "inrWhole", direction: "up", grains: ["dayPart"], kind: "split", split: { of: "sph", by: "dayPart" }, compute: (a) => div(a.net, a.admits), appears: ["Sales"] }),

  /* 3.3 Interval funnel */
  m({ id: "fn_admits", name: "Admits", group: "Funnel", definition: "Admits for shows in scope (funnel top).", formula: "Σ admits", sources: ["BO"], unit: "count", format: "count", direction: "neutral", additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.admits : null), appears: ["Footfall", "Operations"] }),
  m({ id: "fn_app_open", name: "Opened the app", group: "Funnel", definition: "Admits with an app session linked to the show (seat QR or booking ID).", formula: "linked sessions", sources: ["APP"], unit: "count", format: "count", direction: "up", additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.fnOpened : null), appears: ["Guests"] }),
  m({ id: "fn_menu_view", name: "Viewed menu", group: "Funnel", definition: "Linked sessions with at least one menu view.", formula: "sessions with a menu view", sources: ["APP"], unit: "count", format: "count", direction: "up", additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.fnMenu : null), appears: ["Guests"] }),
  m({ id: "fn_cart", name: "Added to cart", group: "Funnel", definition: "Sessions with at least one add to cart.", formula: "sessions with an add", sources: ["APP"], unit: "count", format: "count", direction: "up", additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.fnCart : null), appears: ["Guests"] }),
  m({ id: "fn_checkout", name: "Reached payment", group: "Funnel", definition: "Sessions that opened the payment sheet.", formula: "sessions at payment", sources: ["APP"], unit: "count", format: "count", direction: "up", additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.fnPay : null), appears: ["Guests"] }),
  m({ id: "fn_paid", name: "Paid", group: "Funnel", definition: "Sessions with a paid order.", formula: "sessions with a paid order", sources: ["APP"], unit: "count", format: "count", direction: "up", additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.fnPaid : null), appears: ["Guests"] }),
  m({ id: "app_conversion", name: "App conversion", group: "Funnel", definition: "App sessions that ended in a paid order.", formula: "fn_paid ÷ fn_app_open", sources: ["APP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: SHOWG, compute: (a) => div(a.fnPaid, a.fnOpened), appears: ["Guests", "Overview"] }),
  m({ id: "cart_abandon", name: "Cart abandonment", group: "Funnel", definition: "Sessions that added to cart but did not pay.", formula: "1 − fn_paid ÷ fn_cart", sources: ["APP"], unit: "pct", format: "pct", direction: "down", epsilon: PCT_EPS, grains: SHOWG, compute: (a) => (a.fnCart ? 1 - a.fnPaid / a.fnCart : null), appears: ["Guests"] }),
  m({ id: "qr_expiry_rate", name: "Counter-QR expiry rate", short: "QR expiry", group: "Funnel", definition: "Pay-at-counter orders whose 5-minute QR expired unpaid.", formula: "expired ÷ pay-at-counter orders", sources: ["APP", "CTR"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.qrExpired, a.counterPayPlaced), appears: ["Operations"], appOnly: true }),
  m({ id: "interval_share", name: "Interval share of sales", short: "Interval share", group: "Funnel", definition: "Share of net sales placed in interval windows (10 min before the interval to its end).", formula: "interval net sales ÷ net_sales", sources: ["APP", "CTR", "BO"], unit: "pct", format: "pct", direction: "neutral", epsilon: PCT_EPS, grains: SALES, compute: (a) => div(a.intervalNet, a.net), appears: ["Sales", "Operations"] }),
  m({ id: "interval_sales_per_min", name: "Interval sales per minute", short: "Interval ₹/min", group: "Funnel", definition: "Interval-window net sales per interval minute offered.", formula: "interval net sales ÷ interval minutes", sources: ["APP", "CTR", "BO"], unit: "inr_per_min", format: "perMin", direction: "up", epsilon: 1, grains: SHOWG, compute: (a) => div(a.intervalNet, a.intervalMinutes), appears: ["Operations", "Explore"] }),

  /* 3.4 Operations and speed */
  m({ id: "accept_time", name: "Time to accept", short: "Accept", group: "Operations", definition: "Median time from release to the counter accepting.", formula: "median(acceptedAt − (releasedAt ?? placedAt))", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: ORDER, compute: med("accept"), appears: ["Operations"] }),
  m({ id: "prep_time", name: "Prep time", short: "Prep", group: "Operations", definition: "Median time from accept to ready. By item: the orders that item paced (its prep time set the target).", formula: "median(readyAt − acceptedAt)", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: SALES, compute: med("prep"), appears: ["Operations", "Explore"] }),
  m({ id: "prep_time_p90", name: "Prep time (p90)", short: "Prep p90", group: "Operations", definition: "90th percentile of accept-to-ready.", formula: "p90(readyAt − acceptedAt)", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: SALES, compute: med("prep", 0.9), appears: ["Operations"] }),
  m({ id: "prep_vs_target", name: "Prep vs target", group: "Operations", definition: "Orders prepared within the target set by their slowest item.", formula: "orders with prep ≤ target ÷ orders", sources: ["CTR", "RCP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.prepOnTarget, a.prepCounted), appears: ["Operations"] }),
  m({ id: "handover_time", name: "Ready to hand-over", short: "Hand-over", group: "Operations", definition: "Median time from ready to collected (pickup) or out with a runner (seat).", formula: "median(doneAt − readyAt | outAt − readyAt)", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: ORDER, compute: med("handover"), appears: ["Operations"], appOnly: true }),
  m({ id: "delivery_time", name: "Seat-delivery time", short: "Delivery", group: "Operations", definition: "Median time from out with a runner to delivered at the seat.", formula: "median(doneAt − outAt)", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: ORDER, compute: med("delivery"), appears: ["Operations"], appOnly: true }),
  m({ id: "fulfil_time", name: "Order-to-hand time", short: "Order-to-hand", group: "Operations", definition: "Median time from release to the guest holding the order.", formula: "median(doneAt − (releasedAt ?? placedAt))", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: ORDER, compute: med("fulfil"), appears: ["Overview", "Operations", "Explore"] }),
  m({ id: "fulfil_time_p90", name: "Order-to-hand time (p90)", short: "Order-to-hand p90", group: "Operations", definition: "90th percentile of release to hand-over.", formula: "p90(doneAt − (releasedAt ?? placedAt))", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: ORDER, compute: med("fulfil", 0.9), appears: ["Overview", "Operations"] }),
  m({ id: "served_in_interval", name: "Served before interval ends", short: "Served in interval", group: "Operations", definition: "Interval-window orders handed over before the interval ended.", formula: "interval orders with doneAt ≤ intervalEnd ÷ interval orders", sources: ["CTR", "BO"], unit: "pct", format: "pct1", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.intervalServed, a.intervalServed + a.intervalMissed), target: (s) => s.targets.servedInInterval, appears: ["Overview", "Operations", "Alerts"] }),
  m({ id: "missed_interval", name: "Missed-interval orders", short: "Missed", group: "Operations", definition: "Interval-window orders handed over after the interval ended.", formula: "count(doneAt > intervalEnd)", sources: ["CTR", "BO"], unit: "count", format: "count", direction: "down", epsilon: 0.5, additive: true, grains: ORDER, compute: (a) => a.intervalMissed, appears: ["Operations", "Alerts"] }),
  m({ id: "late_rate", name: "Late rate", group: "Operations", definition: "Orders that reached the counter's late urgency at any stage.", formula: "late orders ÷ orders", sources: ["CTR"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.late, a.orders), appears: ["Operations"] }),
  m({ id: "uncollected_rate", name: "Uncollected rate", group: "Operations", definition: "Pickup orders left more than 8 minutes after ready.", formula: "pickups ready > 8 min ÷ pickup orders", sources: ["CTR"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.uncollected, a.pickupDone), appears: ["Operations"], appOnly: true }),
  m({ id: "nudges_per_order", name: "Nudges per pickup order", short: "Nudges", group: "Operations", definition: "Collection reminders sent per pickup order.", formula: "Σ nudges ÷ pickup orders", sources: ["CTR"], unit: "decimal", format: "dec2", direction: "down", epsilon: 0.01, grains: ORDER, compute: (a) => div(a.nudges, a.pickupDone), appears: ["Operations"], appOnly: true }),
  m({ id: "peak_concurrency", name: "Peak open orders", short: "Peak open", group: "Operations", definition: "Most orders open at once (new, preparing or ready).", formula: "max simultaneous open orders", sources: ["CTR"], unit: "count", format: "count", direction: "neutral", epsilon: 0.5, grains: SHOWG, compute: (a) => (a.shows ? a.peakOpenMax : null), appears: ["Operations", "Shows"] }),
  m({ id: "throughput_peak", name: "Peak throughput", group: "Operations", definition: "Most orders handed over in any 5-minute window.", formula: "max hand-overs per 5 min", sources: ["CTR"], unit: "count", format: "count", direction: "up", epsilon: 0.5, grains: SHOWG, compute: (a) => (a.shows ? a.throughputMax : null), appears: ["Operations"] }),
  m({ id: "stockout_minutes", name: "Stock-out minutes", short: "Stock-outs", group: "Operations", definition: "Minutes items were marked unavailable during trading hours.", formula: "Σ unavailable minutes", sources: ["CTR"], unit: "minutes", format: "hmm", direction: "down", epsilon: 1, additive: true, grains: [...TIME, "item", "category"], compute: (a) => a.stockoutMinutes, appears: ["Operations", "Menu", "Inventory"] }),
  m({ id: "accepting_pause_min", name: "Minutes not accepting", short: "Paused", group: "Operations", definition: "Minutes the counter's accepting-orders switch was off.", formula: "Σ paused minutes", sources: ["CTR"], unit: "minutes", format: "minutes", direction: "down", epsilon: 1, additive: true, grains: TIME, compute: (a) => a.pauseMinutes, appears: ["Operations"] }),

  /* 3.5 Quality */
  m({ id: "accuracy", name: "Order accuracy", short: "Accuracy", group: "Quality", definition: "Orders without a wrong- or missing-item issue.", formula: "1 − wrong or missing ÷ orders", sources: ["APP", "CTR"], unit: "pct", format: "pct1", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => (a.orders ? 1 - (a.issueWrong + a.issueMissing) / a.orders : null), appears: ["Overview", "Operations"] }),
  m({ id: "issue_rate", name: "Issue rate", group: "Quality", definition: "Orders with any guest-raised issue.", formula: "orders with an issue ÷ orders", sources: ["APP", "CTR"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.issues, a.orders), appears: ["Operations"] }),
  m({ id: "issue_resolve_time", name: "Issue resolution time", short: "Resolve", group: "Quality", definition: "Median time from an issue being raised to resolved.", formula: "median(resolvedAt − raisedAt)", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 5000, grains: ORDER, compute: med("issueResolve"), appears: ["Operations"] }),
  m({ id: "rating", name: "Average rating", short: "Rating", group: "Quality", definition: "Mean of 1–5 order ratings from the app.", formula: "mean(rating)", sources: ["APP"], unit: "rating", format: "rating", direction: "up", epsilon: 0.01, grains: ORDER, compute: (a) => (a.rated >= 3 ? a.ratingSum / a.rated : null), target: (s) => s.targets.rating, appears: ["Overview", "Guests"], appOnly: true }),
  m({ id: "rating_response", name: "Rating response rate", short: "Rated", group: "Quality", definition: "App orders that were rated.", formula: "rated ÷ app orders", sources: ["APP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.rated, a.appOrders), appears: ["Guests"], appOnly: true }),
  m({ id: "low_rating_share", name: "Low ratings", group: "Quality", definition: "Ratings of 2 stars or fewer.", formula: "ratings ≤ 2 ÷ ratings", sources: ["APP"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.lowRatings, a.rated), appears: ["Guests", "Alerts"], appOnly: true }),
  m({ id: "handover_mismatch", name: "Hand-over mismatches", short: "Mismatches", group: "Quality", definition: "Scan or keypad mismatches caught by the hand-over dialog.", formula: "mismatches ÷ hand-overs", sources: ["CTR"], unit: "pct", format: "pct2", direction: "down", epsilon: 0.0005, grains: ORDER, compute: (a) => div(a.mismatches, a.handovers), appears: ["Operations"] }),

  /* 3.6 Menu engineering and costing */
  m({ id: "food_cost", name: "Food cost per unit", short: "Food cost", group: "Menu", definition: "Recipe ingredient cost at today's prices for the default configuration (blended across the option mix sold above item level).", formula: "Σ recipe qty × unit cost ÷ yield", sources: ["RCP"], unit: "inr", format: "inr2", direction: "down", epsilon: 0.01, grains: ITEM, compute: (a, c) => { const it = itemOf(a, c); if (it) return c.cost.defaultCost(a.productIdx); return div(a.cogs, a.units - a.uncostedUnits); }, appears: ["Recipes"] }),
  m({ id: "food_cost_pct", name: "Food cost %", group: "Menu", definition: "Food cost as a share of the net menu price (ex-GST).", formula: "food_cost ÷ net price", sources: ["RCP"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: [...ITEM, ...ORDER.filter((g) => g !== "total")], compute: (a, c) => { const it = itemOf(a, c); if (it && a.key === it.product.id) { const fc = c.cost.defaultCost(a.productIdx); return fc == null ? null : div(fc, it.price); } return div(a.cogs, a.menuValue); }, appears: ["Recipes", "Menu", "Alerts"], grainNote: "Banded by each category's target in Settings." }),
  m({ id: "unit_margin", name: "Margin per unit", short: "Unit margin", group: "Menu", definition: "Net menu price minus food cost, at today's menu.", formula: "net price − food_cost", sources: ["RCP"], unit: "inr", format: "inr2", direction: "up", epsilon: 0.5, grains: ITEM, compute: (a, c) => { const it = itemOf(a, c); if (it && a.key === it.product.id) { const fc = c.cost.defaultCost(a.productIdx); return fc == null ? null : it.price - fc; } return div(a.menuValue - a.cogs, a.units - a.uncostedUnits); }, appears: ["Recipes", "Menu"] }),
  m({ id: "margin_pct", name: "Margin %", group: "Menu", definition: "Unit margin as a share of the net menu price.", formula: "unit_margin ÷ net price", sources: ["RCP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ITEM, compute: (a, c) => { const it = itemOf(a, c); if (it && a.key === it.product.id) { const fc = c.cost.defaultCost(a.productIdx); return fc == null ? null : div(it.price - fc, it.price); } return a.menuValue ? 1 - a.cogs / a.menuValue : null; }, appears: ["Recipes"] }),
  m({ id: "cogs", name: "Cost of goods sold", short: "COGS", group: "Menu", definition: "Units sold × food cost for the options chosen, at today's recipes and ingredient costs.", formula: "Σ units × food_cost(options)", sources: ["APP", "CTR", "RCP"], unit: "inr", format: "inr", direction: "neutral", epsilon: 1, additive: true, grains: SALES, compute: (a) => a.cogs, appears: ["Sales", "Overview"] }),
  m({ id: "contribution", name: "Contribution", group: "Menu", definition: "Net sales minus cost of goods (at today's recipes).", formula: "net_sales − cogs", sources: ["APP", "CTR", "RCP"], unit: "inr", format: "inr", direction: "up", epsilon: 1, additive: true, grains: SALES, compute: contribution, appears: ["Overview", "Sales", "Recipes"] }),
  m({ id: "contribution_pct", name: "Contribution margin", short: "Contribution %", group: "Menu", definition: "Contribution as a share of net sales.", formula: "contribution ÷ net_sales", sources: ["APP", "CTR", "RCP"], unit: "pct", format: "pct1", direction: "up", epsilon: PCT_EPS, grains: SALES, compute: (a) => div(contribution(a), a.net), target: (s) => s.targets.contributionPct, appears: ["Overview"] }),
  m({ id: "popularity_index", name: "Popularity index", short: "Popularity", group: "Menu", definition: "Item units against an even share of units; 0.7× or more counts as popular (the 70% rule).", formula: "item units ÷ (total units ÷ item count)", sources: ["APP", "CTR"], unit: "ratio", format: "ratio", direction: "up", epsilon: 0.01, grains: ["item"], compute: (a) => (a.sliceUnits && a.sliceItems ? a.units / (a.sliceUnits / a.sliceItems) : null), appears: ["Recipes"] }),
  m({ id: "me_class", name: "Menu-engineering class", short: "Class", group: "Menu", definition: "Star (popular, margin ≥ weighted average), Plowhorse (popular, lower margin), Puzzle (less popular, higher margin), Dog (neither).", formula: "popularity ≥ 0.7 × margin ≥ weighted average", sources: ["APP", "CTR", "RCP"], unit: "label", format: "meClass", direction: "neutral", grains: ["item"], kind: "label", compute: (a, c) => { if (!a.sliceUnits || !a.sliceItems || !a.sliceCostedUnits) return null; const it = itemOf(a, c); const fc = it ? c.cost.defaultCost(a.productIdx) : null; if (!it || fc == null) return null; const pop = a.units / (a.sliceUnits / a.sliceItems) >= 0.7; const hi = it.price - fc >= a.sliceMargin / a.sliceCostedUnits; return pop ? (hi ? 0 : 1) : hi ? 2 : 3; }, appears: ["Recipes", "Menu"] }),
  m({ id: "interval_fit", name: "Interval fit", group: "Menu", definition: "Contribution earned per minute of kitchen time: how well an item suits a 15-minute rush.", formula: "unit_margin ÷ prepMinutes", sources: ["RCP"], unit: "inr_per_min", format: "perMin", direction: "up", epsilon: 0.5, grains: ["item"], compute: (a, c) => { const it = itemOf(a, c); const fc = it ? c.cost.defaultCost(a.productIdx) : null; return it && fc != null ? (it.price - fc) / Math.max(0.5, it.prepMinutes) : null; }, appears: ["Recipes", "Explore"] }),
  m({ id: "mix_share", name: "Sales mix", short: "Mix", group: "Menu", definition: "Item share of net sales.", formula: "item net sales ÷ net_sales", sources: ["APP", "CTR"], unit: "pct", format: "pct1", direction: "neutral", epsilon: PCT_EPS, grains: ["item", "category"], compute: (a) => div(a.net, a.sliceNet), appears: ["Sales", "Menu"] }),
  m({ id: "option_uptake", name: "Option uptake", group: "Menu", definition: "Lines of a product choosing each option.", formula: "lines with option ÷ lines of the product", sources: ["APP", "CTR"], unit: "pct", format: "pct", direction: "neutral", grains: ["item"], kind: "distribution", appears: ["Menu"] }),

  /* 3.7 Discounts (Filters.promo selects the code) */
  m({ id: "redemptions", name: "Redemptions", group: "Discounts", definition: "Orders that used the code.", formula: "count(orders with code)", sources: ["APP"], unit: "count", format: "count", direction: "neutral", epsilon: 0.5, additive: true, grains: ORDER, compute: (a) => a.redeemOrders, appears: ["Discounts"], appOnly: true }),
  m({ id: "redemption_rate", name: "Redemption rate", group: "Discounts", definition: "Eligible app orders (while the code was active) that used it.", formula: "redemptions ÷ eligible app orders", sources: ["APP"], unit: "pct", format: "pct", direction: "neutral", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.redeemOrders, a.eligibleOrders), appears: ["Discounts"], appOnly: true }),
  m({ id: "disc_cost", name: "Discount cost", group: "Discounts", definition: "Discount value given under the code.", formula: "Σ code discount", sources: ["APP"], unit: "inr", format: "inr", direction: "down", epsilon: 1, additive: true, grains: ORDER, compute: (a) => a.redeemDisc, appears: ["Discounts"], appOnly: true }),
  m({ id: "disc_aov_lift", name: "AOV lift", group: "Discounts", definition: "Basket of redeeming orders (before the code) against matched non-redeeming orders of the same day-part, tier and fulfilment.", formula: "AOV(redeeming) − AOV(matched baseline)", sources: ["APP"], unit: "inr", format: "inrWhole", direction: "up", epsilon: 1, grains: ORDER, compute: (a) => { const b = baseline(a); return b && a.redeemOrders ? (a.redeemNet + a.redeemDisc) / a.redeemOrders - b.aov : null; }, appears: ["Discounts"], appOnly: true, estimate: true }),
  m({ id: "disc_incremental", name: "Incremental contribution (est.)", short: "Incremental", group: "Discounts", definition: "Extra contribution per redeeming order over its matched baseline, times redemptions, plus all contribution from guests whose first app order used the code.", formula: "(redeeming contribution − baseline) × redemptions + new-guest contribution", sources: ["APP", "RCP"], unit: "inr", format: "inr", direction: "up", epsilon: 1, grains: ORDER, compute: incremental, appears: ["Discounts"], appOnly: true, estimate: true }),
  m({ id: "disc_roi", name: "Discount ROI", group: "Discounts", definition: "Incremental contribution earned per rupee of discount; 1.0× pays for itself.", formula: "disc_incremental ÷ disc_cost", sources: ["APP", "RCP"], unit: "ratio", format: "ratio1", direction: "up", epsilon: 0.05, grains: ORDER, compute: (a) => { const inc = incremental(a); return inc == null ? null : div(inc, a.redeemDisc); }, appears: ["Discounts", "Alerts"], appOnly: true, estimate: true }),
  m({ id: "disc_margin_after", name: "Margin after discount", group: "Discounts", definition: "Contribution on redeeming orders as a share of their net sales.", formula: "(net − cogs) ÷ net, redeeming orders", sources: ["APP", "RCP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.redeemNet - a.redeemCogs, a.redeemNet), appears: ["Discounts"], appOnly: true }),
  m({ id: "new_guest_share", name: "New-guest share", group: "Discounts", definition: "Redemptions on a guest's first app order.", formula: "first-order redemptions ÷ redemptions", sources: ["APP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.redeemNewGuest, a.redeemOrders), appears: ["Discounts"], appOnly: true }),
  m({ id: "min_spend_stretch", name: "Min-spend stretch", group: "Discounts", definition: "Redeeming orders within ₹50 above the minimum spend: evidence the threshold pulled baskets up.", formula: "orders in [min, min + 50] ÷ redemptions", sources: ["APP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.redeemStretch, a.redeemOrders), appears: ["Discounts"], appOnly: true }),

  /* 3.8 Staffing and runners */
  m({ id: "labour_hours", name: "Staffed hours", group: "Staffing", definition: "Rostered counter and runner hours.", formula: "Σ counter + runner hours", sources: ["CFG"], unit: "hours", format: "hours", direction: "neutral", epsilon: 0.5, additive: true, grains: TIME, compute: (a) => a.labourHours || null, appears: ["Operations"] }),
  m({ id: "sales_per_labour_hr", name: "Sales per labour hour", short: "Sales/labour hr", group: "Staffing", definition: "Net sales for every staffed hour.", formula: "net_sales ÷ labour_hours", sources: ["APP", "CTR", "CFG"], unit: "inr_per_hour", format: "perHour", direction: "up", epsilon: 1, grains: TIME, compute: (a) => div(a.net, a.labourHours), appears: ["Overview", "Operations"] }),
  m({ id: "orders_per_labour_hr", name: "Orders per labour hour", short: "Orders/labour hr", group: "Staffing", definition: "Orders for every staffed hour.", formula: "orders ÷ labour_hours", sources: ["CTR", "CFG"], unit: "decimal", format: "dec1", direction: "up", epsilon: 0.05, grains: TIME, compute: (a) => div(a.orders, a.labourHours), appears: ["Operations"] }),
  m({ id: "labour_pct", name: "Labour cost %", short: "Labour %", group: "Staffing", definition: "Rostered labour cost as a share of net sales.", formula: "labour hours × rate ÷ net_sales", sources: ["CFG"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: TIME, compute: (a) => div(a.labourCost, a.net), target: (s) => s.targets.labourPct, appears: ["Overview", "Operations"] }),
  m({ id: "runner_trips", name: "Deliveries per runner", short: "Per runner", group: "Staffing", definition: "Seat deliveries handed over, per runner on the team.", formula: "seat deliveries ÷ runners", sources: ["CTR"], unit: "count", format: "count", direction: "neutral", epsilon: 0.5, grains: ORDER, compute: (a) => (a.seatDone ? a.seatDone / RUNNERS.length : null), appears: ["Operations"], appOnly: true }),
  m({ id: "runner_util", name: "Runner utilisation", short: "Runner util.", group: "Staffing", definition: "Time runners spent delivering as a share of runner time on shift inside interval windows (target band 55–80%).", formula: "delivering time ÷ runner time in interval windows", sources: ["CTR", "CFG"], unit: "pct", format: "pct", direction: "neutral", epsilon: PCT_EPS, grains: TIME, compute: (a) => (a.runnerIntervalHours ? Math.min(1, a.runnerBusyMs / 3_600_000 / a.runnerIntervalHours) : null), appears: ["Operations"] }),
  m({ id: "runner_wait", name: "Wait for a runner", short: "Runner wait", group: "Staffing", definition: "Median time a ready seat order waited for a runner.", formula: "median(outAt − readyAt), seat orders", sources: ["CTR"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: ORDER, compute: med("runnerWait"), appears: ["Operations"], appOnly: true }),
  m({ id: "cost_per_delivery", name: "Cost per seat delivery", short: "Cost/delivery", group: "Staffing", definition: "Runner labour cost per seat delivery.", formula: "runner labour cost ÷ seat deliveries", sources: ["CTR", "CFG"], unit: "inr", format: "inr1", direction: "down", epsilon: 0.5, grains: TIME, compute: (a) => div(a.runnerCost, a.seatDone), appears: ["Operations"] }),
  m({ id: "staff_load", name: "Orders per staff at peak", short: "Load/staff", group: "Staffing", definition: "Peak open orders per counter staff member on shift.", formula: "peak_concurrency ÷ counter staff", sources: ["CTR", "CFG"], unit: "decimal", format: "dec1", direction: "neutral", epsilon: 0.05, grains: SHOWG, compute: (a) => (a.shows ? a.staffLoadMax : null), appears: ["Operations", "Shows"] }),

  /* 3.9 Computer vision (simulated preview) */
  m({ id: "footfall", name: "Footfall", group: "CV", definition: "People entering through the entrance.", formula: "Σ entrance entries", sources: ["CV"], unit: "people", format: "count", direction: "up", epsilon: 0.5, additive: true, grains: [...CVT, "zone"], compute: (a) => a.footfall || null, appears: ["Footfall", "Overview"], venueWide: true }),
  m({ id: "zone_occupancy", name: "Zone occupancy", short: "Occupancy", group: "CV", definition: "Mean people present in a zone per bucket.", formula: "mean(people present)", sources: ["CV"], unit: "people", format: "dec1", direction: "neutral", epsilon: 0.1, grains: ["zone"], compute: (a) => div(a.zoneOccMinutes, a.zoneMinutes), appears: ["Footfall"], venueWide: true }),
  m({ id: "zone_occupancy_peak", name: "Zone peak occupancy", short: "Peak", group: "CV", definition: "Most people present in a zone at once.", formula: "max(people present)", sources: ["CV"], unit: "people", format: "count", direction: "neutral", epsilon: 0.5, grains: ["zone"], compute: (a) => (a.zoneMinutes ? a.zonePeak : null), appears: ["Footfall"], venueWide: true }),
  m({ id: "zone_dwell", name: "Zone dwell", short: "Dwell", group: "CV", definition: "Median time a tracked person stays in a zone.", formula: "median(time in zone)", sources: ["CV"], unit: "duration", format: "dur", direction: "neutral", epsilon: 2000, grains: ["zone"], compute: (a) => (a.zoneDwellW ? (a.zoneDwellSum / a.zoneDwellW) * 1000 : null), appears: ["Footfall"], venueWide: true }),
  m({ id: "lobby_dwell_pre", name: "Pre-show lobby dwell", short: "Lobby dwell", group: "CV", definition: "Median minutes between entrance and corridor for a show's audience.", formula: "median(corridor − entrance)", sources: ["CV", "BO"], unit: "minutes", format: "dec1", direction: "neutral", epsilon: 0.1, grains: SHOWG, compute: (a) => div(a.lobbyDwellAdmits, a.admits), appears: ["Footfall", "Explore"] }),
  m({ id: "queue_len", name: "Queue length", short: "Queue", group: "CV", definition: "Mean people in the concession queue.", formula: "mean(people in queue)", sources: ["CV"], unit: "people", format: "dec1", direction: "down", epsilon: 0.1, grains: CVT, compute: (a) => div(a.queueLenMinutes, a.queueMinutes), appears: ["Footfall", "Operations", "Overview"], venueWide: true }),
  m({ id: "queue_len_peak", name: "Peak queue", group: "CV", definition: "Most people in the concession queue at once.", formula: "max(people in queue)", sources: ["CV"], unit: "people", format: "count", direction: "down", epsilon: 0.5, grains: [...CVT, "show", "interval"], compute: (a) => (a.queueMinutes || a.queueLenPeak ? a.queueLenPeak : null), appears: ["Footfall", "Operations"], venueWide: true }),
  m({ id: "queue_wait", name: "Queue wait", group: "CV", definition: "Median time from joining the queue to reaching the counter.", formula: "median(reach − join)", sources: ["CV"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: CVT, compute: med("queueWait"), appears: ["Footfall", "Operations", "Explore"], venueWide: true }),
  m({ id: "queue_wait_p90", name: "Queue wait (p90)", group: "CV", definition: "90th percentile of joining the queue to reaching the counter.", formula: "p90(reach − join)", sources: ["CV"], unit: "duration", format: "dur", direction: "down", epsilon: 2000, grains: CVT, compute: med("queueWait", 0.9), appears: ["Footfall", "Operations"], venueWide: true }),
  m({ id: "walk_past", name: "Passed the concession", short: "Walk-past", group: "CV", definition: "People whose path crossed the concession frontage.", formula: "count(frontage crossings)", sources: ["CV"], unit: "people", format: "count", direction: "neutral", epsilon: 0.5, additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.cvPassed : null), appears: ["Footfall"] }),
  m({ id: "approach_rate", name: "Approach rate", group: "CV", definition: "Passers who slowed or stopped at the frontage.", formula: "approached ÷ walk_past", sources: ["CV"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: SHOWG, compute: (a) => div(a.cvApproached, a.cvPassed), appears: ["Footfall"] }),
  m({ id: "join_rate", name: "Queue-join rate", group: "CV", definition: "Passers who joined the queue.", formula: "joined ÷ walk_past", sources: ["CV"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: SHOWG, compute: (a) => div(a.cvJoined, a.cvPassed), appears: ["Footfall"] }),
  m({ id: "queue_abandon", name: "Queue abandonment", short: "Abandonment", group: "CV", definition: "People who left the queue before reaching the counter.", formula: "abandoned ÷ joined", sources: ["CV"], unit: "pct", format: "pct1", direction: "down", epsilon: PCT_EPS, grains: [...CVT, "show", "interval", "screen", "movie", "dayPart"], compute: (a) => (a.queueJoined ? a.queueAbandoned / a.queueJoined : div(a.cvAbandoned, a.cvJoined)), appears: ["Footfall", "Alerts"], venueWide: true }),
  m({ id: "flow", name: "Zone-to-zone flow", short: "Flow", group: "CV", definition: "Transitions from one zone to the next, and each as a share of the source zone's exits.", formula: "count(A → B)", sources: ["CV"], unit: "people", format: "count", direction: "neutral", grains: ["zone"], kind: "distribution", appears: ["Footfall"], venueWide: true }),
  m({ id: "heat", name: "Floor heat", group: "CV", definition: "Person-seconds per floor-grid cell.", formula: "Σ person-seconds per cell", sources: ["CV"], unit: "count", format: "count", direction: "neutral", grains: ["zone"], kind: "distribution", appears: ["Footfall"], venueWide: true }),
  m({ id: "cv_coverage", name: "CV coverage", group: "CV", definition: "Share of trading minutes with a healthy camera feed.", formula: "healthy minutes ÷ trading minutes", sources: ["CV"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: DAYS, compute: (a) => div(a.cvCoverageSum, a.cvDays), target: (s) => s.cvCoverageFloor, appears: ["Footfall", "Settings"], venueWide: true }),

  /* 3.10 Guests and loyalty */
  m({ id: "active_guests", name: "Active guests", group: "Guests", definition: "Distinct signed-in guests with at least one order.", formula: "distinct guests with an order", sources: ["APP"], unit: "people", format: "count", direction: "up", epsilon: 0.5, grains: ORDER, compute: (a) => a.guests?.size ?? 0, appears: ["Guests"], appOnly: true }),
  m({ id: "new_guests", name: "New guests", group: "Guests", definition: "Guests whose first app order falls in the period.", formula: "guests with first order in range", sources: ["APP"], unit: "people", format: "count", direction: "up", epsilon: 0.5, grains: ORDER, compute: (a, c) => { if (!a.guests) return 0; let n = 0; const fd = c.ds.index.guestFirstDay; for (const g of a.guests) if (fd[g] >= a.fromDay && fd[g] <= a.toDay) n++; return n; }, appears: ["Guests"], appOnly: true }),
  m({ id: "repeat_rate", name: "Repeat rate", group: "Guests", definition: "Active guests with orders on two or more days in the trailing 60 days.", formula: "guests with ≥ 2 order days (60 d) ÷ active guests", sources: ["APP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a, c) => { if (!a.guests?.size) return null; let n = 0; const lo = a.toDay - 59; for (const g of a.guests) { const ds = c.ds.index.guestOrderDays.get(g)!; let k = 0; for (const d of ds) if (d >= lo && d <= a.toDay && ++k >= 2) break; if (k >= 2) n++; } return n / a.guests.size; }, appears: ["Guests", "Overview"], appOnly: true }),
  m({ id: "visit_gap", name: "Days between visits", short: "Visit gap", group: "Guests", definition: "Median gap between a guest's consecutive order days.", formula: "median(day gaps)", sources: ["APP"], unit: "days", format: "days", direction: "down", epsilon: 0.5, grains: ORDER, compute: (a, c) => { if (!a.guests?.size) return null; const gaps: number[] = []; for (const g of a.guests) { const ds = c.ds.index.guestOrderDays.get(g)!; for (let i = 1; i < ds.length; i++) if (ds[i] <= a.toDay) gaps.push(ds[i] - ds[i - 1]); } if (gaps.length < 5) return null; gaps.sort((x, y) => x - y); return gaps[gaps.length >> 1]; }, appears: ["Guests"], appOnly: true }),
  m({ id: "tier_mix", name: "Tier mix", group: "Guests", definition: "Active guests by loyalty tier.", formula: "active guests by tier ÷ active guests", sources: ["APP"], unit: "pct", format: "pct", direction: "neutral", grains: ["tier"], kind: "split", split: { of: "active_guests", by: "tier" }, compute: (a) => a.guests?.size ?? 0, appears: ["Guests"], appOnly: true }),
  m({ id: "aov_by_tier", name: "AOV by tier", group: "Guests", definition: "Average order value split by loyalty tier.", formula: "aov by tier", sources: ["APP"], unit: "inr", format: "inrWhole", direction: "up", grains: ["tier"], kind: "split", split: { of: "aov", by: "tier" }, compute: (a) => div(a.net, a.orders), appears: ["Guests"], appOnly: true }),
  m({ id: "points_issued", name: "Points issued", group: "Guests", definition: "Loyalty points earned (max(20, total ÷ 15) per order).", formula: "Σ points earned", sources: ["APP"], unit: "count", format: "count", direction: "neutral", epsilon: 0.5, additive: true, grains: ORDER, compute: (a) => a.pointsIssued, appears: ["Guests"], appOnly: true }),
  m({ id: "points_redeemed", name: "Points redeemed", group: "Guests", definition: "Loyalty points spent on orders.", formula: "Σ points redeemed", sources: ["APP"], unit: "count", format: "count", direction: "neutral", epsilon: 0.5, additive: true, grains: ORDER, compute: (a) => a.pointsRedeemed, appears: ["Guests"], appOnly: true }),
  m({ id: "points_liability", name: "Points liability", group: "Guests", definition: "Outstanding points at the end of the period, valued at ₹0.25 a point.", formula: "(issued − redeemed to date) × ₹0.25", sources: ["APP"], unit: "inr", format: "inr", direction: "neutral", epsilon: 1, grains: DAYS, compute: (a, c) => (a.toDay < 0 ? null : (c.pointsCum.issued[a.toDay] - c.pointsCum.redeemed[a.toDay]) * c.settings.costing.pointValue), appears: ["Guests"], appOnly: true }),
  m({ id: "reward_redemptions", name: "Reward redemptions", group: "Guests", definition: "Orders using a voucher created from the rewards catalogue.", formula: "count(orders with a reward voucher)", sources: ["APP"], unit: "count", format: "count", direction: "neutral", epsilon: 0.5, additive: true, grains: ORDER, compute: (a) => a.rewardRedemptions, appears: ["Guests"], appOnly: true }),
  m({ id: "group_order_share", name: "Group-order share", group: "Guests", definition: "App orders merged from a group.", formula: "group orders ÷ app orders", sources: ["APP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: ORDER, compute: (a) => div(a.groupOrders, a.appOrders), appears: ["Guests"], appOnly: true }),
  m({ id: "ltv_90", name: "90-day guest value", short: "90-day value", group: "Guests", definition: "Mean net sales per active guest over the 90-day window.", formula: "Σ guest net (90 d) ÷ active guests", sources: ["APP"], unit: "inr", format: "inrWhole", direction: "up", epsilon: 1, grains: ORDER, compute: (a, c) => { if (!a.guests?.size) return null; const t = guestTable(c.ds); let s = 0; for (const g of a.guests) s += t.net[g]; return s / a.guests.size; }, appears: ["Guests"], appOnly: true }),

  /* 3.11 Cross-source composites */
  m({ id: "capture_rate", name: "Concession capture rate", short: "Capture", group: "Composite", definition: "Purchasing parties (walk-up orders and collected app pickups) against parties that walked past the concession.", formula: "(walk-up orders + pickups collected) ÷ walk_past", sources: ["CV", "CTR", "APP"], unit: "pct", format: "pct", direction: "up", epsilon: PCT_EPS, grains: SHOWG, compute: (a) => (a.cvPassed ? Math.min(1, (a.walkupOrders + a.pickupDone) / a.cvPassed) : null), appears: ["Overview", "Footfall"] }),
  m({ id: "lost_to_queue", name: "Sales lost to the queue (est.)", short: "Lost to queue", group: "Composite", definition: "Queue abandoners × the walk-up order value, weighted by the strike rate.", formula: "abandoned × walk-up AOV × strike", sources: ["CV", "CTR"], unit: "inr", format: "inr", direction: "down", epsilon: 1, additive: false, grains: CVT, compute: (a) => { const aov = div(a.walkupNet, a.walkupOrders); if (aov == null) return a.queueAbandoned ? null : 0; return a.queueAbandoned * aov * LOST_STRIKE; }, appears: ["Overview", "Footfall", "Alerts"], venueWide: true, estimate: true }),
  m({ id: "app_deflection", name: "Queue deflection by app", short: "Deflection", group: "Composite", definition: "Per interval: 1 − peak queue ÷ the queue expected at that admit count with no pre-orders (fitted across intervals). Read alongside the scatter of pre-order share vs peak queue.", formula: "1 − peak queue ÷ expected(admits, 0% pre-order)", sources: ["APP", "CV", "BO"], unit: "pct", format: "pct", direction: "up", grains: ["interval"], kind: "relationship", relation: { x: "preorder_share", y: "queue_len_peak", by: "interval" }, appears: ["Footfall", "Explore"], estimate: true }),
  m({ id: "queue_min_saved", name: "Queue-minutes saved by app", short: "Queue hours saved", group: "Composite", definition: "App interval orders × the CV queue wait in that same interval: the queue time app guests skipped.", formula: "Σ app interval orders × interval queue wait", sources: ["APP", "CV"], unit: "hours", format: "hours", direction: "up", epsilon: 0.1, grains: ORDER, compute: (a) => (a.appIntervalOrders ? a.queueSavedMs / 3_600_000 : null), appears: ["Overview", "Guests"], estimate: true }),
  m({ id: "interval_sla_x_load", name: "Service level under load", group: "Composite", definition: "Served-in-interval against peak open orders per interval; the knee is the counter's real capacity.", formula: "served_in_interval vs peak_concurrency, by interval", sources: ["CTR", "BO"], unit: "pct", format: "pct", direction: "neutral", grains: ["interval"], kind: "relationship", relation: { x: "peak_concurrency", y: "served_in_interval", by: "interval" }, appears: ["Operations", "Shows"] }),
  m({ id: "interval_collision", name: "Interval collision load", short: "Collision load", group: "Composite", definition: "For each 5-minute slot: expected orders from every show in its interval window (admits × trailing strike), against counter capacity.", formula: "Σ shows in interval (admits × strike ÷ covers/order)", sources: ["BO", "CTR"], unit: "count", format: "dec1", direction: "down", grains: ["day"], kind: "distribution", appears: ["Shows", "Operations", "Alerts"] }),
  m({ id: "wait_to_rating", name: "Wait-to-rating slope", group: "Composite", definition: "Change in mean rating for each extra minute of order-to-hand time.", formula: "least-squares slope of rating on fulfil minutes", sources: ["CTR", "APP"], unit: "decimal", format: "stars", direction: "neutral", epsilon: 0.005, grains: ORDER, compute: (a) => ratingSlope(a), appears: ["Operations", "Guests"] }),
  m({ id: "wait_to_reorder", name: "Wait-to-return effect", short: "Return effect", group: "Composite", definition: "Return within 30 days for guests whose first order was late, minus guests whose first order was on time.", formula: "repeat(late first) − repeat(on-time first)", sources: ["CTR", "APP"], unit: "pct", format: "ppDiff", direction: "neutral", epsilon: PCT_EPS, grains: DAYS, compute: (a, c) => { const r = waitToReorder(c.ds, a.fromDay - 60, a.toDay); return r ? r.late - r.onTime : null; }, appears: ["Guests"], appOnly: true }),
  m({ id: "dwell_to_spend", name: "Dwell-to-spend", group: "Composite", definition: "SPH of a show against its audience's pre-show lobby dwell; the slope is ₹ per extra minute.", formula: "sph vs lobby_dwell_pre, by show", sources: ["CV", "BO", "CTR", "APP"], unit: "inr", format: "inrWhole", direction: "neutral", grains: ["show"], kind: "relationship", relation: { x: "lobby_dwell_pre", y: "sph", by: "show" }, appears: ["Footfall", "Explore"] }),
  m({ id: "stockout_loss", name: "Sales lost to stock-outs (est.)", short: "Stock-out loss", group: "Composite", definition: "Stock-out minutes × the item's typical net sales per minute for that weekday and hour.", formula: "Σ minutes × typical ₹/min", sources: ["CTR", "APP"], unit: "inr", format: "inr", direction: "down", epsilon: 1, additive: true, grains: [...TIME, "item", "category"], compute: (a) => a.stockoutLoss, appears: ["Operations", "Menu", "Inventory"], estimate: true }),
  m({ perHead: true, id: "sph_gap", name: "SPH gap to best", short: "SPH gap", group: "Composite", definition: "(Best comparable show's SPH − this show's SPH) × admits; comparable = same film class and day-part, best = 90th percentile of the last 28 days.", formula: "Σ max(0, best SPH − SPH) × admits", sources: ["BO", "APP", "CTR"], unit: "inr", format: "inr", direction: "down", epsilon: 1, additive: true, grains: SHOWG, compute: (a) => (a.shows ? a.sphGap : null), appears: ["Sales", "Shows"], estimate: true }),
  m({ id: "staff_fit", name: "Staffing fit", group: "Composite", definition: "Expected orders in the busiest 5 minutes of each hour (BO admits × trailing strike) against what the rostered counter can hand over in 5 minutes; under 50% is over-staffed, over 100% under-staffed.", formula: "peak expected orders per 5 min ÷ counter capacity per 5 min", sources: ["BO", "CTR", "CFG"], unit: "pct", format: "pct", direction: "neutral", epsilon: PCT_EPS, grains: TIME, compute: (a) => div(a.expectedOrders, a.counterCapacity), appears: ["Operations"] }),
  m({ id: "reconciliation", name: "Admits vs CV entries", short: "CV ÷ admits", group: "Composite", definition: "CV entrance count against BO admits per day; 1.05–1.15 is normal (escorts, staff, re-entries).", formula: "CV entries ÷ admits", sources: ["CV", "BO"], unit: "ratio", format: "ratio", direction: "neutral", epsilon: 0.005, grains: DAYS, compute: (a) => div(a.cvEntries, a.cvAdmits), appears: ["Footfall", "Settings"], venueWide: true }),
  m({ id: "seat_delivery_uplift", name: "Seat-delivery uplift", short: "Seat uplift", group: "Composite", definition: "AOV of seat orders (plus the fee) over pickup orders, net of runner cost per delivery.", formula: "AOV(seat) + fee − AOV(pickup) − cost_per_delivery", sources: ["APP", "CTR", "CFG"], unit: "inr", format: "inrWhole", direction: "up", epsilon: 1, grains: TIME, compute: (a) => { if (!a.seatOrders || !a.pickupOrders || !a.seatDone) return null; return (a.seatNet + a.fee) / a.seatOrders - a.pickupNet / a.pickupOrders - a.runnerCost / a.seatDone; }, appears: ["Operations", "Sales"] }),
  m({ id: "contribution_per_interval_min", name: "Contribution per interval minute", short: "Contribution/interval min", group: "Composite", definition: "Interval-window contribution per interval minute offered: the efficiency of the scarce 15 minutes.", formula: "(interval net − interval cogs) ÷ interval minutes", sources: ["APP", "CTR", "RCP", "BO"], unit: "inr_per_min", format: "perMin", direction: "up", epsilon: 1, grains: SHOWG, compute: (a) => div(a.intervalNet - a.intervalCogs, a.intervalMinutes), appears: ["Overview", "Explore"] }),
];

/* ---------------- discount helpers ---------------- */

/** Matched baseline: redeeming orders re-weighted onto non-redeeming cells (day-part × tier × fulfilment). */
function baseline(a: Acc): { aov: number; contribution: number } | null {
  if (!a.cellRedeemN || !a.cellBaseN || !a.redeemOrders) return null;
  let n = 0;
  let net = 0;
  let con = 0;
  for (let c = 0; c < a.cellRedeemN.length; c++) {
    const r = a.cellRedeemN[c];
    if (!r || !a.cellBaseN[c]) continue;
    n += r;
    net += (r * a.cellBaseNet![c]) / a.cellBaseN[c];
    con += (r * a.cellBaseContribution![c]) / a.cellBaseN[c];
  }
  return n ? { aov: net / n, contribution: con / n } : null;
}
function incremental(a: Acc): number | null {
  const b = baseline(a);
  if (!b || !a.redeemOrders) return null;
  const redeemContribution = (a.redeemNet + a.redeemDisc - a.redeemCogs) / a.redeemOrders;
  const existing = a.redeemOrders - a.redeemNewGuest;
  return (redeemContribution - b.contribution) * existing + a.redeemNewContribution;
}

/** ★ per minute: weighted least squares of mean rating on fulfil minute (0..20). */
function ratingSlope(a: Acc): number | null {
  if (!a.ratingByMin || !a.ratedByMin) return null;
  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < a.ratedByMin.length; i++) {
    const w = a.ratedByMin[i];
    if (!w) continue;
    const y = a.ratingByMin[i] / w;
    n += w;
    sx += w * i;
    sy += w * y;
    sxx += w * i * i;
    sxy += w * i * y;
  }
  const den = n * sxx - sx * sx;
  return n >= 30 && den > 0 ? (n * sxy - sx * sy) / den : null;
}

/* ---------------- lookups ---------------- */

const BY_ID = new Map(METRICS.map((d) => [d.id, d]));
export function getMetric(id: string): MetricDef {
  const d = BY_ID.get(id);
  if (!d) throw new Error(`Unknown metric "${id}"`);
  return d;
}
export function hasMetric(id: string): boolean {
  return BY_ID.has(id);
}
/** Register a stream-owned metric (plan §8.0: additive entries only). */
export function registerMetric(def: MetricDef): void {
  if (BY_ID.has(def.id)) return;
  METRICS.push(def);
  BY_ID.set(def.id, def);
}

/** Scalar value of a metric from an accumulator. */
export function metricValue(id: string, acc: Acc, ctx: MetricCtx): number | null {
  const d = getMetric(id);
  if (!d.compute) return null;
  if (d.perHead && acc.channelScoped) return null;
  const v = d.compute(acc, ctx);
  return v == null || !Number.isFinite(v) ? null : v;
}

/** Is a grain valid for a metric? Returns null when valid, or a plain-language reason. */
export function grainReason(id: string, g: Grain): string | null {
  const d = getMetric(id);
  if (d.grains.includes(g)) return null;
  if (d.grainNote) return d.grainNote;
  if (d.venueWide && g !== "zone") return `${d.name} comes from the cameras, which see the whole venue, not individual ${GRAIN_LABEL[g].toLowerCase()}s.`;
  if (g === "zone") return `${d.name} isn't measured per zone.`;
  if (g === "item" || g === "category") return `${d.name} is measured per order, not per ${GRAIN_LABEL[g].toLowerCase()}.`;
  return `${d.name} can't be split by ${GRAIN_LABEL[g].toLowerCase()}.`;
}

/** Metrics usable as scalars (Explore pickers). */
export function scalarMetrics(): MetricDef[] {
  return METRICS.filter((d) => d.kind === "scalar" && d.compute);
}

/** Two metrics share a grain (Explore relate mode). */
export function commonGrains(a: string, b: string): Grain[] {
  const x = getMetric(a).grains;
  const y = new Set(getMetric(b).grains);
  return x.filter((g) => y.has(g));
}
