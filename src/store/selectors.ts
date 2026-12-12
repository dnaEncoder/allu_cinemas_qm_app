/* ==========================================================================
   Pure selectors. Take state (or parts of it) + `now` (app-time ms).
   Use them inside hooks (see hooks.ts) or in event handlers with getState().
   ========================================================================== */
import type {
  CartLine,
  CartTotals,
  Fulfilment,
  GroupItem,
  GroupParticipant,
  Movie,
  Order,
  OrderStatus,
  OrderStep,
  ResolvedTheme,
  SeatSession,
  SessionPhase,
  ThemePreference,
  Tier,
  Voucher,
} from "@/types";
import type { AppState } from "./types";
import { getMovie } from "@/data/movies";
import { DEFAULT_USUAL_PRODUCT_ID, getProduct } from "@/data/products";
import {
  LINK_SHOW_STARTED_AGO_MIN,
  ORDER_BY_LEAD_MIN,
  SEAT_DELIVERY_FEE,
  findPromo,
  TAX_RATE,
  THEATRE,
  scheduleFor,
} from "@/data/session";
import { POINT_VALUE_INR, TIERS } from "@/data/rewards";
import { GROUP_SCRIPT_PARTICIPANTS } from "@/data/group";
import { defaultSelections, lineKeyFor } from "@/lib/options";

const MIN = 60_000;

/* ---------- Session ---------- */

export interface SessionTimeline {
  session: SeatSession;
  movie: Movie | undefined;
  phase: SessionPhase;
  showStart: number;
  intervalStart: number;
  intervalEnd: number;
  showEnd: number;
  /** 0..1 progress through the whole show (incl. interval). */
  progress: number;
  /** 0..1 positions of the interval on the progress bar. */
  intervalStartAt: number;
  intervalEndAt: number;
  /** ms until the interval starts (null once it has started). */
  msToInterval: number | null;
  /** ms left in the interval (only during the interval). */
  msLeftInInterval: number | null;
  /** "Order by" cutoff (interval start − ORDER_BY_LEAD_MIN). Null after the interval starts. */
  orderBy: number | null;
  /** Whether "Ready at interval" scheduling is still possible. */
  canScheduleForInterval: boolean;
}

type SessionState = Pick<AppState, "session" | "sessionAnchor">;

export function getSessionTimeline(state: SessionState, now: number): SessionTimeline | null {
  const { session, sessionAnchor } = state;
  if (!session || sessionAnchor == null) return null;
  const movie = getMovie(session.movieId);
  const sched = scheduleFor(movie?.runtimeMin ?? 150);
  const showStart = sessionAnchor;
  const intervalStart = showStart + sched.intervalStartMin * MIN;
  const intervalEnd = showStart + sched.intervalEndMin * MIN;
  const showEnd = showStart + sched.showEndMin * MIN;
  const span = showEnd - showStart;

  let phase: SessionPhase;
  if (now < showStart) phase = "pre-show";
  else if (now < intervalStart) phase = "in-show";
  else if (now < intervalEnd) phase = "interval";
  else if (now < showEnd) phase = "in-show";
  else phase = "post-show";

  const orderByAt = intervalStart - ORDER_BY_LEAD_MIN * MIN;
  return {
    session,
    movie,
    phase,
    showStart,
    intervalStart,
    intervalEnd,
    showEnd,
    progress: Math.min(1, Math.max(0, (now - showStart) / span)),
    intervalStartAt: (intervalStart - showStart) / span,
    intervalEndAt: (intervalEnd - showStart) / span,
    msToInterval: now < intervalStart ? intervalStart - now : null,
    msLeftInInterval: phase === "interval" ? intervalEnd - now : null,
    orderBy: now < intervalStart ? orderByAt : null,
    canScheduleForInterval: now < intervalStart - 2 * MIN,
  };
}

/** 'pre-show' | 'in-show' | 'interval' | 'post-show'. 'pre-show' when no seat is linked. */
export function getPhase(state: SessionState, now: number): SessionPhase {
  return getSessionTimeline(state, now)?.phase ?? "pre-show";
}

/** Anchor for a newly linked session: show started ~40 min before `now`. */
export function freshSessionAnchor(now: number): number {
  return now - LINK_SHOW_STARTED_AGO_MIN * MIN;
}

/** Theme actually applied: auto → auditorium during in-show / interval. */
export function resolveTheme(pref: ThemePreference, phase: SessionPhase, hasSession: boolean): ResolvedTheme {
  if (pref !== "auto") return pref;
  if (!hasSession) return "lobby";
  return phase === "in-show" || phase === "interval" ? "auditorium" : "lobby";
}

/** "Screen 1 · G12" */
export function seatText(session: SeatSession | null): string {
  if (!session) return "No seat linked";
  return `${session.screen} · ${session.row}${session.seat}`;
}

/* ---------- Kitchen load ---------- */

export interface CounterLoad {
  level: "quiet" | "steady" | "busy";
  waitMin: number;
  counter: number;
  /** "Counter 3 is busy · about 9 min" */
  label: string;
}

export function getCounterLoad(timeline: SessionTimeline | null, now: number): CounterLoad {
  const counter = THEATRE.counter;
  let level: CounterLoad["level"] = "quiet";
  if (timeline) {
    if (timeline.phase === "interval") level = "busy";
    else if (timeline.msToInterval != null && timeline.msToInterval < 15 * MIN) level = "steady";
  }
  // small, deterministic wobble so the number feels alive
  const wobble = Math.floor(now / (2 * MIN)) % 2;
  const waitMin = level === "busy" ? 8 + wobble : level === "steady" ? 5 + wobble : 3;
  const word = level === "busy" ? "busy" : level === "steady" ? "steady" : "quiet";
  return { level, waitMin, counter, label: `Counter ${counter} is ${word} · about ${waitMin} min` };
}

/* ---------- Cart ---------- */

export interface VoucherCheck {
  ok: boolean;
  discount: number;
  /** Why it doesn't apply, when !ok. */
  reason?: string;
}

/** Whether a voucher applies to the given lines, and its discount. */
export function checkVoucher(voucher: Voucher, lines: CartLine[], now: number): VoucherCheck {
  if (voucher.usedAt) return { ok: false, discount: 0, reason: "Already used" };
  if (now > voucher.expiresAt) return { ok: false, discount: 0, reason: "Expired" };
  const b = voucher.benefit;
  if (b.kind === "perk") return { ok: false, discount: 0, reason: "Use at the box office" };
  if (b.kind === "free-item") {
    const matches = lines.filter((l) => l.productId === b.productId);
    if (matches.length === 0) {
      const name = getProduct(b.productId)?.name ?? "the item";
      return { ok: false, discount: 0, reason: `Add ${name} to use this` };
    }
    return { ok: true, discount: Math.min(...matches.map((l) => l.unitPrice)) };
  }
  const eligible = lines
    .filter((l) => !b.category || getProduct(l.productId)?.category === b.category)
    .reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  if (eligible === 0) return { ok: false, discount: 0, reason: b.category ? `Add a ${b.category.replace(/s$/, "")} to use this` : "Cart is empty" };
  if (b.minSpend && eligible < b.minSpend) {
    return { ok: false, discount: 0, reason: `Spend ₹${b.minSpend - eligible} more to use this` };
  }
  return { ok: true, discount: Math.min(b.amount, eligible) };
}

export interface PromoCheck {
  ok: boolean;
  discount: number;
  /** Why it doesn't apply, when !ok ("unknown" codes get a generic message). */
  reason?: string;
  /** Normalised code, when recognised. */
  code?: string;
}

/** Whether a promo code applies to an item total (₹), and its discount. */
export function checkPromo(code: string, subtotal: number): PromoCheck {
  const promo = findPromo(code);
  if (!promo) return { ok: false, discount: 0, reason: "We couldn't find that code. Check the spelling and try again." };
  if (promo.expired) return { ok: false, discount: 0, code: promo.code, reason: `${promo.code} ended on ${promo.expired}.` };
  if (promo.minSpend && subtotal < promo.minSpend) {
    return { ok: false, discount: 0, code: promo.code, reason: `Add ₹${promo.minSpend - subtotal} more to use ${promo.code}.` };
  }
  const raw = promo.kind === "percent" ? Math.round(subtotal * promo.value) : promo.value;
  const discount = Math.min(raw, promo.max ?? Infinity, subtotal);
  return { ok: true, discount, code: promo.code };
}

export function computeLinePrepMinutes(lines: CartLine[]): number {
  return lines.reduce((max, l) => Math.max(max, getProduct(l.productId)?.prepMinutes ?? 0), 0);
}

type CartState = Pick<
  AppState,
  "cartLines" | "fulfilment" | "appliedVoucherId" | "promoCode" | "pointsToRedeem" | "vouchers" | "points" | "statusPoints"
>;

/**
 * Totals: subtotal, 5% tax, seat-delivery fee (waived for Grandeur+),
 * voucher → promo → points discounts, each capped so total never goes below 0.
 */
export function computeCartTotals(state: CartState, now: number): CartTotals {
  const lines = state.cartLines;
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const tax = Math.round(subtotal * TAX_RATE);
  const tier = getTierInfo(state.statusPoints).tier;
  const feeWaived = tier.id === "grandeur" || tier.id === "legacy";
  const deliveryFee = state.fulfilment === "seat" && itemCount > 0 && !feeWaived ? SEAT_DELIVERY_FEE : 0;

  let remaining = subtotal + tax + deliveryFee;

  let voucherDiscount = 0;
  const voucher = state.appliedVoucherId ? state.vouchers.find((v) => v.id === state.appliedVoucherId) : undefined;
  if (voucher) {
    const check = checkVoucher(voucher, lines, now);
    if (check.ok) voucherDiscount = Math.min(check.discount, remaining);
  }
  remaining -= voucherDiscount;

  let promoDiscount = 0;
  if (state.promoCode) {
    const promo = checkPromo(state.promoCode, subtotal);
    if (promo.ok) promoDiscount = Math.min(promo.discount, remaining);
  }
  remaining -= promoDiscount;

  const pointsValue = Math.floor(Math.min(state.pointsToRedeem, state.points) * POINT_VALUE_INR);
  const pointsDiscount = Math.min(pointsValue, remaining);
  remaining -= pointsDiscount;

  const discount = voucherDiscount + promoDiscount + pointsDiscount;
  return {
    itemCount,
    subtotal,
    tax,
    deliveryFee,
    voucherDiscount,
    promoDiscount,
    pointsDiscount,
    discount,
    total: Math.max(0, remaining),
    prepMinutes: computeLinePrepMinutes(lines),
  };
}

/** Points actually burned for a given points discount (₹ → points). */
export function pointsForDiscount(pointsDiscount: number): number {
  return Math.ceil(pointsDiscount / POINT_VALUE_INR);
}

/** Total quantity of a product in the cart, across all configurations. */
export function productQuantityInCart(lines: CartLine[], productId: string): number {
  return lines.filter((l) => l.productId === productId).reduce((n, l) => n + l.quantity, 0);
}

/** The cart line for a product's default configuration (what the card stepper controls). */
export function defaultLineKey(productId: string): string | null {
  const product = getProduct(productId);
  if (!product) return null;
  return lineKeyFor(productId, defaultSelections(product));
}

/* ---------- Orders ---------- */

/** Status derived from timestamps and now. Survives reloads; never stored. */
export function getOrderStatus(o: Order, now: number): OrderStatus {
  if (o.cancelledAt) return "cancelled";
  if (!o.paidAt) return o.expiresAt != null && now >= o.expiresAt ? "expired" : "awaiting_payment";
  if (o.fulfilment === "pickup") {
    if (o.collectedAt != null && now >= o.collectedAt) return "collected";
  } else if ((o.collectedAt != null && now >= o.collectedAt) || (o.deliveredAt != null && now >= o.deliveredAt)) {
    return "delivered";
  }
  if (o.readyAt != null && now >= o.readyAt) return o.fulfilment === "seat" ? "on_the_way" : "ready";
  if (o.prepStartAt != null && now >= o.prepStartAt) return "preparing";
  return o.schedule === "interval" ? "scheduled" : "placed";
}

export const ACTIVE_STATUSES: OrderStatus[] = ["awaiting_payment", "scheduled", "placed", "preparing", "ready", "on_the_way"];
export const DONE_STATUSES: OrderStatus[] = ["collected", "delivered", "expired", "cancelled"];

export function isActiveStatus(s: OrderStatus): boolean {
  return ACTIVE_STATUSES.includes(s);
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; short: string; tone: "neutral" | "info" | "accent" | "success" | "warning" | "danger" | "primary" }
> = {
  awaiting_payment: { label: "Awaiting payment", short: "Pay at counter", tone: "warning" },
  scheduled: { label: "Scheduled for interval", short: "Scheduled", tone: "info" },
  placed: { label: "Order placed", short: "Placed", tone: "primary" },
  preparing: { label: "Preparing", short: "Preparing", tone: "primary" },
  ready: { label: "Ready for pickup", short: "Ready", tone: "accent" },
  on_the_way: { label: "On the way to your seat", short: "On the way", tone: "accent" },
  collected: { label: "Collected", short: "Collected", tone: "success" },
  delivered: { label: "Delivered", short: "Delivered", tone: "success" },
  expired: { label: "QR expired", short: "Expired", tone: "danger" },
  cancelled: { label: "Cancelled", short: "Cancelled", tone: "neutral" },
};

export interface OrderEta {
  /** What the countdown is counting to. */
  kind: "payment" | "kitchen-start" | "ready" | "delivery" | "none";
  targetAt: number | null;
  msLeft: number;
}

/** Live countdown target for an order. */
export function getOrderEta(o: Order, now: number): OrderEta {
  const s = getOrderStatus(o, now);
  const mk = (kind: OrderEta["kind"], targetAt: number | undefined | null): OrderEta =>
    targetAt == null ? { kind: "none", targetAt: null, msLeft: 0 } : { kind, targetAt, msLeft: Math.max(0, targetAt - now) };
  switch (s) {
    case "awaiting_payment":
      return mk("payment", o.expiresAt);
    case "scheduled":
    case "placed":
    case "preparing":
      return mk("ready", o.readyAt);
    case "on_the_way":
      return mk("delivery", o.deliveredAt);
    default:
      return mk("none", null);
  }
}

/** 0..1 progress for rings: prep progress while preparing, etc. */
export function getOrderProgress(o: Order, now: number): number {
  const s = getOrderStatus(o, now);
  if (s === "preparing" && o.prepStartAt != null && o.readyAt != null) {
    return Math.min(1, (now - o.prepStartAt) / Math.max(1, o.readyAt - o.prepStartAt));
  }
  if (s === "on_the_way" && o.readyAt != null && o.deliveredAt != null) {
    return Math.min(1, (now - o.readyAt) / Math.max(1, o.deliveredAt - o.readyAt));
  }
  if (s === "awaiting_payment" && o.expiresAt != null) {
    return Math.max(0, (o.expiresAt - now) / Math.max(1, o.expiresAt - o.placedAt));
  }
  if (s === "ready" || s === "collected" || s === "delivered") return 1;
  return 0;
}

/** The 4-step progress: Placed · Preparing · Ready/On the way · Collected/Delivered. */
export function getOrderSteps(o: Order, now: number): OrderStep[] {
  const s = getOrderStatus(o, now);
  const seat = o.fulfilment === "seat";
  const idx: Record<OrderStatus, number> = {
    awaiting_payment: 0,
    expired: 0,
    cancelled: 0,
    scheduled: 0,
    placed: 0,
    preparing: 1,
    ready: 2,
    on_the_way: 2,
    collected: 4,
    delivered: 4,
  };
  const current = idx[s];
  const defs: { key: OrderStep["key"]; label: string; at: number | undefined }[] = [
    { key: "placed", label: s === "awaiting_payment" ? "Pay" : "Placed", at: o.paidAt ?? o.placedAt },
    { key: "preparing", label: "Preparing", at: o.prepStartAt },
    { key: "ready", label: seat ? "On the way" : "Ready", at: o.readyAt },
    { key: "done", label: seat ? "Delivered" : "Collected", at: seat ? (o.collectedAt ?? o.deliveredAt) : o.collectedAt },
  ];
  return defs.map((d, i) => {
    const state: OrderStep["state"] = i < current ? "done" : i === current ? "current" : "upcoming";
    const reached = d.at != null && now >= d.at;
    return { key: d.key, label: d.label, state, at: d.at, estimated: !reached };
  });
}

export interface QueueInfo {
  ordersAhead: number;
  /** "4 orders ahead of you" / "You're next" / "" */
  label: string;
}

/** Simple, clock-derived queue position. */
export function getQueueInfo(o: Order, now: number): QueueInfo {
  const s = getOrderStatus(o, now);
  const base = 3 + (Number(o.id.slice(-1)) % 3);
  let ahead = 0;
  if (s === "placed" || s === "scheduled" || s === "awaiting_payment") ahead = base;
  else if (s === "preparing") ahead = Math.ceil(base * (1 - getOrderProgress(o, now)) - 0.5);
  const label =
    s === "placed" || s === "scheduled" || s === "preparing" || s === "awaiting_payment"
      ? ahead <= 0
        ? "You're next"
        : `${ahead} ${ahead === 1 ? "order" : "orders"} ahead of you`
      : "";
  return { ordersAhead: Math.max(0, ahead), label };
}

/** Active orders (newest first). */
export function getActiveOrders(orders: Order[], now: number): Order[] {
  return orders.filter((o) => isActiveStatus(getOrderStatus(o, now)));
}

/** The order the Live Order pill shows: ready first, then most recent active. */
export function getLiveOrder(orders: Order[], now: number): Order | null {
  const active = getActiveOrders(orders, now);
  const ready = active.find((o) => {
    const s = getOrderStatus(o, now);
    return s === "ready" || s === "on_the_way";
  });
  return ready ?? active[0] ?? null;
}

/** Kitchen timestamps from paidAt. */
export function kitchenTimes(
  paidAt: number,
  o: Pick<Order, "acceptMs" | "prepMs" | "deliveryMs" | "fulfilment" | "scheduledFor">,
): Pick<Order, "prepStartAt" | "readyAt" | "deliveredAt"> {
  let prepStartAt = paidAt + o.acceptMs;
  if (o.scheduledFor != null) {
    const travel = o.fulfilment === "seat" ? o.deliveryMs : 0;
    prepStartAt = Math.max(prepStartAt, o.scheduledFor - o.prepMs - travel);
  }
  const readyAt = prepStartAt + o.prepMs;
  return {
    prepStartAt,
    readyAt,
    deliveredAt: o.fulfilment === "seat" ? readyAt + o.deliveryMs : undefined,
  };
}

export function fulfilmentLabel(f: Fulfilment): string {
  return f === "seat" ? "Seat delivery" : "Counter pickup";
}

/* ---------- Loyalty ---------- */

export interface TierInfo {
  tier: Tier;
  next: Tier | null;
  /** 0..1 progress from current tier floor to next tier. 1 at top tier. */
  progress: number;
  pointsToNext: number;
}

export function getTierInfo(statusPoints: number): TierInfo {
  let tier = TIERS[0];
  for (const t of TIERS) if (statusPoints >= t.min) tier = t;
  const next = TIERS[TIERS.indexOf(tier) + 1] ?? null;
  if (!next) return { tier, next: null, progress: 1, pointsToNext: 0 };
  const progress = (statusPoints - tier.min) / (next.min - tier.min);
  return { tier, next, progress: Math.min(1, Math.max(0, progress)), pointsToNext: next.min - statusPoints };
}

/** Unused, unexpired vouchers. */
export function getUsableVouchers(vouchers: Voucher[], now: number): Voucher[] {
  return vouchers.filter((v) => !v.usedAt && now <= v.expiresAt);
}

/* ---------- User ---------- */

export interface UsualPick {
  productId: string;
  selections: Record<string, string[]>;
  /** times ordered (0 for the fallback) */
  count: number;
}

/** Most-ordered configuration across orders; falls back to the Classic Combo with defaults. */
export function getUsual(orders: Order[]): UsualPick {
  const counts = new Map<string, UsualPick>();
  for (const o of orders) {
    if (o.cancelledAt) continue;
    for (const line of o.items) {
      const prev = counts.get(line.key);
      counts.set(line.key, {
        productId: line.productId,
        selections: line.selections,
        count: (prev?.count ?? 0) + line.quantity,
      });
    }
  }
  let best: UsualPick | null = null;
  for (const pick of counts.values()) if (!best || pick.count > best.count) best = pick;
  if (best && getProduct(best.productId)) return best;
  const fallback = getProduct(DEFAULT_USUAL_PRODUCT_ID);
  return { productId: DEFAULT_USUAL_PRODUCT_ID, selections: fallback ? defaultSelections(fallback) : {}, count: 0 };
}

/* ---------- Notifications ---------- */

export function getUnreadCount(state: Pick<AppState, "notifications">): number {
  return state.notifications.filter((n) => !n.read).length;
}

/* ---------- Group ---------- */

export interface GroupView {
  id: string;
  status: "open" | "merged" | "closed";
  participants: (GroupParticipant & { subtotal: number; itemCount: number })[];
  items: GroupItem[];
  total: number;
  itemCount: number;
  /** True while scripted friends may still join/add. */
  stillActive: boolean;
}

/** Participants and items visible at `now` (scripted entries appear over time). */
export function getGroupView(state: Pick<AppState, "group">, now: number): GroupView | null {
  const g = state.group;
  if (!g) return null;
  const elapsed = now - g.createdAt;
  const participants = g.participants.filter((p) => p.isHost || elapsed >= p.joinAfterMs);
  const items = g.items.filter(
    (i) => !g.removedItemIds.includes(i.id) && (i.addAfterMs == null || elapsed >= i.addAfterMs),
  );
  const withTotals = participants.map((p) => {
    const mine = items.filter((i) => i.participantId === p.id);
    return {
      ...p,
      subtotal: mine.reduce((s, i) => s + i.unitPrice * i.quantity, 0),
      itemCount: mine.reduce((n, i) => n + i.quantity, 0),
    };
  });
  const lastScript = Math.max(
    ...GROUP_SCRIPT_PARTICIPANTS.map((p) => p.joinAfterMs),
    ...g.items.map((i) => i.addAfterMs ?? 0),
  );
  return {
    id: g.id,
    status: g.status,
    participants: withTotals,
    items,
    total: withTotals.reduce((s, p) => s + p.subtotal, 0),
    itemCount: withTotals.reduce((n, p) => n + p.itemCount, 0),
    stillActive: g.status === "open" && elapsed < lastScript,
  };
}
