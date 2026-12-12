import type { DemoSlice, SliceCreator } from "../types";
import { getActiveOrders, getOrderStatus, getSessionTimeline } from "../selectors";
import { appNow } from "../clock";

export const createDemoSlice: SliceCreator<DemoSlice> = (set, get) => ({
  demoOpen: false,
  forcePaymentFailure: false,

  setDemoOpen: (demoOpen) => set({ demoOpen }),

  setForcePaymentFailure: (forcePaymentFailure) => set({ forcePaymentFailure }),

  jumpClock: (ms) => get().shiftClock(ms),

  jumpToInterval: () => {
    const state = get();
    const now = appNow(state);
    const t = getSessionTimeline(state, now);
    if (!t) return;
    if (now < t.intervalStart) state.shiftClock(t.intervalStart - now + 2_000);
  },

  forceOrderReady: (orderId) => {
    const state = get();
    const now = appNow(state);
    const target = orderId
      ? state.orders.find((o) => o.id === orderId)
      : getActiveOrders(state.orders, now).find((o) => {
          const s = getOrderStatus(o, now);
          return s !== "ready" && s !== "on_the_way";
        });
    if (!target) return;
    set((s) => ({
      orders: s.orders.map((o) => {
        if (o.id !== target.id) return o;
        const paidAt = o.paidAt ?? now;
        const prepStartAt = Math.min(o.prepStartAt ?? now, now);
        return {
          ...o,
          paidAt,
          expiresAt: undefined,
          prepStartAt,
          readyAt: now,
          deliveredAt: o.fulfilment === "seat" ? now + o.deliveryMs : undefined,
        };
      }),
    }));
  },

  expireQr: (orderId) => {
    const state = get();
    const now = appNow(state);
    const target = orderId
      ? state.orders.find((o) => o.id === orderId)
      : state.orders.find((o) => getOrderStatus(o, now) === "awaiting_payment");
    if (!target) return;
    set((s) => ({ orders: s.orders.map((o) => (o.id === target.id ? { ...o, expiresAt: now - 1 } : o)) }));
  },

  // Implemented in store/index.ts (needs the store's initial-state factory).
  resetEverything: () => {},
});
