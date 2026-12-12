import type { Order, OrderLine } from "@/types";
import type { OrdersSlice, SliceCreator } from "../types";
import { getProduct } from "@/data/products";
import { COUNTER_QR_VALID_MS, THEATRE, seatLabel } from "@/data/session";
import { RATING_BONUS_POINTS, pointsForOrder } from "@/data/rewards";
import { describeSelections } from "@/lib/options";
import { generateOrderId, generateToken } from "@/lib/ids";
import { fakeFetch } from "@/lib/fakeFetch";
import { formatINR } from "@/lib/format";
import {
  computeCartTotals,
  getOrderStatus,
  getSessionTimeline,
  kitchenTimes,
  pointsForDiscount,
} from "../selectors";
import { appNow } from "../clock";

const MIN = 60_000;
/** Base durations in minutes, multiplied by timeScale. */
const ACCEPT_MIN = 1;
const DELIVERY_MIN = 4;

export const ordersInitial = (seed: Order[] = []) => ({ orders: seed });

export const createOrdersSlice: SliceCreator<OrdersSlice> = (set, get) => {
  const patch = (orderId: string, fn: (o: Order) => Partial<Order>) =>
    set((s) => ({ orders: s.orders.map((o) => (o.id === orderId ? { ...o, ...fn(o) } : o)) }));

  return {
    ...ordersInitial(),

    placeOrder: (method) => {
      const state = get();
      if (state.cartLines.length === 0) return null;
      const now = appNow(state);
      const totals = computeCartTotals(state, now);
      const scale = state.timeScale;
      const timeline = getSessionTimeline(state, now);
      const scheduled = state.schedule === "interval" && !!timeline?.canScheduleForInterval;

      const items: OrderLine[] = state.cartLines.map((l) => {
        const p = getProduct(l.productId);
        return {
          key: l.key,
          productId: l.productId,
          name: p?.name ?? l.productId,
          selections: l.selections,
          summary: p ? describeSelections(p, l.selections) : "",
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          image: p?.image,
          icon: p?.icon ?? "popcorn",
          veg: p?.veg ?? true,
        };
      });

      let id = generateOrderId();
      while (state.orders.some((o) => o.id === id)) id = generateOrderId();

      const base: Order = {
        id,
        token: generateToken(),
        items,
        totals,
        paymentMethod: method,
        fulfilment: state.fulfilment,
        schedule: scheduled ? "interval" : "asap",
        scheduledFor: scheduled && timeline ? timeline.intervalStart : undefined,
        counter: THEATRE.counter,
        seatLabel: state.session ? seatLabel(state.session) : "—",
        screen: state.session?.screen ?? "",
        acceptMs: Math.round(ACCEPT_MIN * MIN * scale),
        prepMs: Math.round(Math.max(1, totals.prepMinutes) * MIN * scale),
        deliveryMs: Math.round(DELIVERY_MIN * MIN * scale),
        placedAt: now,
        voucherId: totals.voucherDiscount > 0 ? (state.appliedVoucherId ?? undefined) : undefined,
      promoCode: totals.promoDiscount > 0 ? (state.promoCode ?? undefined) : undefined,
        pointsRedeemed: totals.pointsDiscount > 0 ? pointsForDiscount(totals.pointsDiscount) : 0,
      };

      const order: Order =
        method === "counter"
          ? { ...base, expiresAt: now + COUNTER_QR_VALID_MS }
          : { ...base, paidAt: now, ...kitchenTimes(now, base) };

      // consume voucher + points
      if (order.voucherId) {
        set((s) => ({
          vouchers: s.vouchers.map((v) => (v.id === order.voucherId ? { ...v, usedAt: now, usedOrderId: order.id } : v)),
        }));
      }
      if (order.pointsRedeemed > 0) {
        get().addPoints(-order.pointsRedeemed, `Redeemed at checkout · ${order.id}`, "redeemed", order.id);
      }

      set((s) => ({
        orders: [order, ...s.orders],
        cartLines: [],
        appliedVoucherId: null,
        promoCode: null,
        pointsToRedeem: 0,
        paymentMethod: method,
      }));
      return order;
    },

    payAndPlaceOrder: async (method) => {
      await fakeFetch(1400);
      if (get().forcePaymentFailure) {
        return { ok: false, error: "Your bank declined this payment. No money was taken." };
      }
      const order = get().placeOrder(method);
      if (!order) return { ok: false, error: "Your cart is empty." };
      return { ok: true, order };
    },

    confirmCounterPayment: (orderId) => {
      const now = appNow(get());
      patch(orderId, (o) => (o.paidAt || o.cancelledAt ? {} : { paidAt: now, expiresAt: undefined, ...kitchenTimes(now, o) }));
    },

    markCollected: (orderId) => {
      const now = appNow(get());
      const o = get().orders.find((x) => x.id === orderId);
      if (!o || o.collectedAt || !o.paidAt || o.cancelledAt) return;
      patch(orderId, () => ({ collectedAt: now }));
      get().settleOrder(orderId);
    },

    settleOrder: (orderId) => {
      const state = get();
      const now = appNow(state);
      const o = state.orders.find((x) => x.id === orderId);
      if (!o || o.settledAt) return;
      const status = getOrderStatus(o, now);
      if (status !== "collected" && status !== "delivered") return;
      const earned = pointsForOrder(o.totals.total);
      patch(orderId, () => ({ settledAt: now, pointsEarned: earned }));
      state.addPoints(earned, `Order ${o.id} · ${o.items.length} ${o.items.length === 1 ? "item" : "items"}`, "earned", o.id);
      state.pushNotification({
        kind: "points",
        title: `+${earned} points earned`,
        body: `For order ${o.id} (${formatINR(o.totals.total)}). Enjoy the rest of the show.`,
        href: "/rewards",
      });
      state.showToast({ message: `+${earned} points earned`, tone: "success" });
    },

    markReadyAnnounced: (orderId) => patch(orderId, (o) => (o.readyAnnouncedAt ? {} : { readyAnnouncedAt: appNow(get()) })),

    reorder: (orderId) => {
      const o = get().orders.find((x) => x.id === orderId);
      if (!o) return 0;
      let added = 0;
      for (const line of o.items) {
        const product = getProduct(line.productId);
        if (!product) continue;
        if (get().addToCart(line.productId, line.selections, line.quantity)) added++;
      }
      return added;
    },

    rateOrder: (orderId, stars, tags = []) => {
      const o = get().orders.find((x) => x.id === orderId);
      if (!o) return;
      const first = !o.rating;
      patch(orderId, () => ({ rating: { stars: Math.min(5, Math.max(1, Math.round(stars))), tags, at: appNow(get()) } }));
      if (first) get().addPoints(RATING_BONUS_POINTS, `Thanks for rating ${o.id}`, "bonus", o.id);
    },

    cancelOrder: (orderId) => {
      const state = get();
      const now = appNow(state);
      const o = state.orders.find((x) => x.id === orderId);
      if (!o) return false;
      const status = getOrderStatus(o, now);
      if (!["awaiting_payment", "scheduled", "placed", "expired"].includes(status)) return false;
      patch(orderId, () => ({ cancelledAt: now }));
      if (o.voucherId) {
        set((s) => ({
          vouchers: s.vouchers.map((v) => (v.id === o.voucherId ? { ...v, usedAt: undefined, usedOrderId: undefined } : v)),
        }));
      }
      if (o.pointsRedeemed > 0) state.addPoints(o.pointsRedeemed, `Refund · cancelled ${o.id}`, "refund", o.id);
      return true;
    },

    refreshQr: (orderId) => {
      const now = appNow(get());
      patch(orderId, (o) => (o.paidAt || o.cancelledAt ? {} : { expiresAt: now + COUNTER_QR_VALID_MS }));
    },
  };
};
