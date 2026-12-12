/* ==========================================================================
   React hooks over the store. All time-based values come from useNow(),
   which already includes the demo clock offset.
   ========================================================================== */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useShallow } from "zustand/react/shallow";
import type { Order, OrderStatus, ResolvedTheme, SessionPhase } from "@/types";
import { useAppStore } from "./index";
import {
  computeCartTotals,
  getActiveOrders,
  getGroupView,
  getLiveOrder,
  getOrderStatus,
  getSessionTimeline,
  getTierInfo,
  getUnreadCount,
  getUsual,
  productQuantityInCart,
  resolveTheme,
} from "./selectors";

/* ---------- Clock ---------- */

type Ticker = { subscribe: (cb: () => void) => () => void };
const tickers = new Map<number, Ticker>();

function getTicker(ms: number): Ticker {
  let t = tickers.get(ms);
  if (!t) {
    const listeners = new Set<() => void>();
    let id: ReturnType<typeof setInterval> | undefined;
    t = {
      subscribe(cb) {
        listeners.add(cb);
        if (listeners.size === 1) id = setInterval(() => listeners.forEach((l) => l()), ms);
        return () => {
          listeners.delete(cb);
          if (listeners.size === 0 && id) clearInterval(id);
        };
      },
    };
    tickers.set(ms, t);
  }
  return t;
}

/**
 * App time in ms (Date.now() + demo clock offset), re-rendering every
 * `intervalMs`. Values are bucketed to the interval so siblings agree.
 */
export function useNow(intervalMs = 1000): number {
  const real = useSyncExternalStore(
    getTicker(intervalMs).subscribe,
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
  );
  const offset = useAppStore((s) => s.clockOffsetMs);
  return real + offset;
}

/* ---------- Session ---------- */

export function useSessionTimeline() {
  const now = useNow();
  const { session, sessionAnchor } = useAppStore(useShallow((s) => ({ session: s.session, sessionAnchor: s.sessionAnchor })));
  return useMemo(() => getSessionTimeline({ session, sessionAnchor }, now), [session, sessionAnchor, now]);
}

export function usePhase(): SessionPhase {
  return useSessionTimeline()?.phase ?? "pre-show";
}

export function useResolvedTheme(): ResolvedTheme {
  const phase = usePhase();
  const pref = useAppStore((s) => s.themePreference);
  const hasSession = useAppStore((s) => s.session !== null);
  return resolveTheme(pref, phase, hasSession);
}

/* ---------- Cart ---------- */

export function useCartTotals() {
  const now = useNow(5000);
  const slice = useAppStore(
    useShallow((s) => ({
      cartLines: s.cartLines,
      fulfilment: s.fulfilment,
      appliedVoucherId: s.appliedVoucherId,
      promoCode: s.promoCode,
      pointsToRedeem: s.pointsToRedeem,
      vouchers: s.vouchers,
      points: s.points,
      statusPoints: s.statusPoints,
    })),
  );
  return useMemo(() => computeCartTotals(slice, now), [slice, now]);
}

export function useCartCount(): number {
  return useAppStore((s) => s.cartLines.reduce((n, l) => n + l.quantity, 0));
}

/** Total quantity of a product in the cart (all configurations). */
export function useProductCartQuantity(productId: string): number {
  return useAppStore((s) => productQuantityInCart(s.cartLines, productId));
}

/* ---------- Orders ---------- */

export function useOrder(orderId: string | undefined): Order | undefined {
  return useAppStore((s) => (orderId ? s.orders.find((o) => o.id === orderId) : undefined));
}

/** Derived status, live. */
export function useOrderStatus(order: Order | undefined): OrderStatus | null {
  const now = useNow();
  return order ? getOrderStatus(order, now) : null;
}

export function useActiveOrders(): Order[] {
  const now = useNow();
  const orders = useAppStore((s) => s.orders);
  return useMemo(() => getActiveOrders(orders, now), [orders, now]);
}

/** The order shown in the Live Order pill (ready first, then most recent active). */
export function useLiveOrder(): Order | null {
  const now = useNow();
  const orders = useAppStore((s) => s.orders);
  return useMemo(() => getLiveOrder(orders, now), [orders, now]);
}

/* ---------- Loyalty / user / notifications / group ---------- */

export function useTierInfo() {
  const statusPoints = useAppStore((s) => s.statusPoints);
  return useMemo(() => getTierInfo(statusPoints), [statusPoints]);
}

export function useUnreadCount(): number {
  return useAppStore(getUnreadCount);
}

export function useUsual() {
  const orders = useAppStore((s) => s.orders);
  return useMemo(() => getUsual(orders), [orders]);
}

export function useIsFavourite(productId: string): boolean {
  return useAppStore((s) => s.favourites.includes(productId));
}

export function useGroupView() {
  const now = useNow();
  const group = useAppStore((s) => s.group);
  return useMemo(() => getGroupView({ group }, now), [group, now]);
}

/* ---------- Loading ---------- */

/** True for `ms` after mount. Pair with <Skeleton> for simulated latency. */
export function useSimulatedLoading(ms = 450): boolean {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return loading;
}
