/* Counter dashboard state. In-memory on purpose: a fresh, live-looking rush on every load.
   Staff actions drive every stage change; each guest-facing change records the exact
   notification the customer app would show. */
import { create } from "zustand";
import { getProduct } from "@/data/products";
import { playChime } from "@/lib/chime";
import { uid } from "@/lib/ids";
import { formatINR } from "@/lib/format";
import type { CounterEvent, CounterOrder, CounterToast, Runner, ScreenShow } from "./types";
import {
  COUNTER_NO,
  QR_VALID_MS,
  RELEASE_LEAD_MS,
  STOCK_IDS,
  buildRunners,
  buildShows,
  nudgeNotice,
  onTheWayNotice,
  randomOrder,
  readyNotice,
  runnerName,
  seedOrders,
} from "./seed";

export type FulfilmentFilter = "all" | "pickup" | "seat";
export type CounterTheme = "lobby" | "auditorium";

interface CounterState {
  shows: ScreenShow[];
  orders: CounterOrder[];
  runners: Runner[];
  stock: Record<string, boolean>;
  accepting: boolean;
  simulate: boolean;
  lastArrivalAt: number;
  /** Order ids that arrived since load, highlighted briefly. */
  fresh: Record<string, number>;

  selectedId: string | null;
  scanOpen: boolean;
  /** Order the scan dialog is verifying (Hand over from a card), or null for a free scan. */
  scanTarget: string | null;
  historyOpen: boolean;
  query: string;
  fulfilmentFilter: FulfilmentFilter;
  screenFilter: string | null;
  theme: CounterTheme;
  toasts: CounterToast[];

  tick: (now: number) => void;
  accept: (id: string) => void;
  takePayment: (id: string, via: "Cash" | "UPI at counter" | "Card at counter") => void;
  extendQr: (id: string) => void;
  togglePacked: (id: string, key: string) => void;
  markReady: (id: string) => void;
  assignRunner: (id: string, runnerId: string) => void;
  complete: (id: string) => void;
  nudge: (id: string) => void;
  startEarly: (id: string) => void;
  cancel: (id: string, reason: string) => void;
  resolveIssue: (id: string) => void;
  setRunnerStatus: (runnerId: string, status: Runner["status"]) => void;
  toggleStock: (productId: string) => void;
  setAccepting: (v: boolean) => void;
  setSimulate: (v: boolean) => void;
  simulateArrival: () => void;

  select: (id: string | null) => void;
  setScanOpen: (v: boolean, target?: string | null) => void;
  setHistoryOpen: (v: boolean) => void;
  setQuery: (q: string) => void;
  setFulfilmentFilter: (f: FulfilmentFilter) => void;
  setScreenFilter: (s: string | null) => void;
  setTheme: (t: CounterTheme) => void;
  toast: (t: Omit<CounterToast, "id">) => void;
  dismissToast: (id: string) => void;
  resetBoard: () => void;
}

function initial(now: number) {
  const shows = buildShows(now);
  return {
    shows,
    orders: seedOrders(now, shows),
    runners: buildRunners().map((r) => (r.id === "r1" ? { ...r, status: "delivering" as const } : r)),
    stock: Object.fromEntries(STOCK_IDS.map((id) => [id, id !== "chicken-hot-dog"])),
    accepting: true,
    simulate: true,
    lastArrivalAt: now,
    fresh: {},
  };
}

const firstName = (o: CounterOrder) => o.guest.name.split(" ")[0];

export const useCounter = create<CounterState>()((set, get) => {
  const patch = (id: string, fn: (o: CounterOrder) => Partial<CounterOrder>) =>
    set((s) => ({ orders: s.orders.map((o) => (o.id === id ? { ...o, ...fn(o) } : o)) }));
  const log = (o: CounterOrder, ...events: CounterEvent[]) => [...o.events, ...events];
  const find = (id: string) => get().orders.find((o) => o.id === id);

  /** Snapshot an order (and runners) so a toast can undo the last step. */
  const snapshot = (id: string) => {
    const before = find(id);
    const runners = get().runners;
    return () => {
      if (!before) return;
      set((s) => ({ orders: s.orders.map((o) => (o.id === id ? before : o)), runners }));
    };
  };

  return {
    ...initial(Date.now()),
    selectedId: null,
    scanOpen: false,
    scanTarget: null,
    historyOpen: false,
    query: "",
    fulfilmentFilter: "all",
    screenFilter: null,
    theme: "lobby",
    toasts: [],

    tick: (now) => {
      const s = get();
      // 1. Interval pre-orders drop onto the board RELEASE_LEAD_MS before their interval.
      const due = s.orders.filter((o) => o.stage === "scheduled" && o.scheduledFor != null && o.scheduledFor - RELEASE_LEAD_MS <= now);
      if (due.length) {
        set((st) => ({
          orders: st.orders.map((o) =>
            due.some((d) => d.id === o.id)
              ? { ...o, stage: "new", releasedAt: now, events: log(o, { at: now, kind: "staff", label: "Released for the interval", detail: "Pre-order moved to Incoming" }) }
              : o,
          ),
          fresh: { ...st.fresh, ...Object.fromEntries(due.map((d) => [d.id, now])) },
        }));
        get().toast({
          tone: "new",
          title: `${due.length} interval ${due.length === 1 ? "pre-order" : "pre-orders"} released`,
          detail: `${due[0].screen} interval starts soon. Start them now.`,
        });
      }
      // 2. Simulated read receipts: guests open the ping 12–40 s after it lands.
      const unseen = get().orders.filter((o) => o.notifiedAt && !o.seenAt && now - o.notifiedAt > 12_000 + (o.token.charCodeAt(3) % 5) * 7_000);
      if (unseen.length) {
        set((st) => ({
          orders: st.orders.map((o) =>
            unseen.some((u) => u.id === o.id)
              ? { ...o, seenAt: now, events: log(o, { at: now, kind: "app", label: "Guest opened the notification" }) }
              : o,
          ),
        }));
      }
      // 3. Simulated arrivals from the app, every 35–60 s.
      if (s.simulate && s.accepting && now - s.lastArrivalAt > 35_000 + (s.orders.length % 5) * 6_000) get().simulateArrival();
      // 4. Clear "fresh" highlights after 10 s.
      const fresh = get().fresh;
      const stale = Object.keys(fresh).filter((id) => now - fresh[id] > 10_000);
      if (stale.length) {
        const next = { ...fresh };
        for (const id of stale) delete next[id];
        set({ fresh: next });
      }
    },

    simulateArrival: () => {
      const now = Date.now();
      const o = randomOrder(now, get().shows, get().stock);
      set((s) => ({ orders: [o, ...s.orders], lastArrivalAt: now, fresh: { ...s.fresh, [o.id]: now } }));
      playChime();
      get().toast({
        tone: "new",
        title: `New order ${o.token}`,
        detail: `${o.fulfilment === "seat" ? `Seat delivery · ${o.screen} · Seat ${o.seat}` : `Pickup · ${o.screen}`}${o.payment === "counter" ? " · pays at counter" : ""}`,
      });
    },

    accept: (id) => {
      const now = Date.now();
      const undo = snapshot(id);
      patch(id, (o) => ({
        stage: "preparing",
        acceptedAt: now,
        events: log(o, { at: now, kind: "staff", label: "Accepted · prep started", detail: "Guest sees “Preparing”" }),
      }));
      const o = find(id)!;
      get().toast({ tone: "neutral", title: `${o.token} accepted`, detail: `${firstName(o)} now sees “Preparing”.`, undo });
    },

    takePayment: (id, via) => {
      const now = Date.now();
      const undo = snapshot(id);
      patch(id, (o) => ({
        stage: "preparing",
        paid: true,
        paymentVia: via,
        qrExpiresAt: undefined,
        acceptedAt: now,
        events: log(
          o,
          { at: now, kind: "pay", label: `Paid at counter · ${via}`, detail: formatINR(o.total) },
          { at: now, kind: "staff", label: "Accepted · prep started", detail: "Guest sees “Preparing”" },
        ),
      }));
      const o = find(id)!;
      get().toast({ tone: "success", title: `${formatINR(o.total)} collected · ${o.token}`, detail: "Sent to prep.", undo });
    },

    extendQr: (id) => {
      const now = Date.now();
      patch(id, (o) => ({
        qrExpiresAt: now + QR_VALID_MS,
        events: log(o, { at: now, kind: "staff", label: "Payment QR extended 5 min" }),
      }));
    },

    togglePacked: (id, key) =>
      patch(id, (o) => ({ items: o.items.map((it) => (it.key === key ? { ...it, packed: !it.packed } : it)) })),

    markReady: (id) => {
      const now = Date.now();
      const undo = snapshot(id);
      const before = find(id);
      if (!before) return;
      const pickup = before.fulfilment === "pickup";
      patch(id, (o) => ({
        stage: "ready",
        readyAt: now,
        items: o.items.map((it) => ({ ...it, packed: true })),
        ...(pickup ? { notifiedAt: now, seenAt: undefined } : {}),
        events: pickup
          ? log(o, { at: now, kind: "staff", label: "Marked ready" }, readyNotice(o, now))
          : log(o, { at: now, kind: "staff", label: "Marked ready", detail: "Waiting for a runner" }),
      }));
      get().toast(
        pickup
          ? { tone: "notify", title: `${firstName(before)} notified · ${before.token} is ready`, detail: readyNotice(before, now).detail, undo }
          : { tone: "neutral", title: `${before.token} ready for a runner`, detail: `Seat ${before.seat} · ${before.screen}. Assign someone to deliver it.`, undo },
      );
    },

    assignRunner: (id, runnerId) => {
      const now = Date.now();
      const undo = snapshot(id);
      patch(id, (o) => ({
        stage: "out",
        runnerId,
        outAt: now,
        notifiedAt: now,
        seenAt: undefined,
        events: log(o, { at: now, kind: "staff", label: `Out with ${runnerName(runnerId)}` }, onTheWayNotice(o, now)),
      }));
      set((s) => ({ runners: s.runners.map((r) => (r.id === runnerId ? { ...r, status: "delivering", orderId: id } : r)) }));
      const o = find(id)!;
      get().toast({ tone: "notify", title: `${firstName(o)} notified · on the way`, detail: onTheWayNotice(o, now).detail, undo });
    },

    complete: (id) => {
      const now = Date.now();
      const undo = snapshot(id);
      const o = find(id);
      if (!o) return;
      patch(id, (x) => ({
        stage: "done",
        doneAt: now,
        events: log(x, { at: now, kind: "staff", label: x.fulfilment === "seat" ? "Delivered to seat" : "Handed over at the counter", detail: "Guest earns loyalty points" }),
      }));
      if (o.runnerId) set((s) => ({ runners: s.runners.map((r) => (r.id === o.runnerId ? { ...r, status: "free", orderId: undefined } : r)) }));
      get().toast({ tone: "success", title: `${o.token} ${o.fulfilment === "seat" ? "delivered" : "handed over"}`, detail: "Moved to history.", undo });
      if (get().selectedId === id) set({ selectedId: null });
    },

    nudge: (id) => {
      const now = Date.now();
      const o = find(id);
      if (!o) return;
      patch(id, (x) => ({ nudges: x.nudges + 1, notifiedAt: now, seenAt: undefined, events: log(x, nudgeNotice(x, now)) }));
      get().toast({ tone: "notify", title: `Reminder sent to ${firstName(o)}`, detail: nudgeNotice(o, now).detail });
    },

    startEarly: (id) => {
      const now = Date.now();
      patch(id, (o) => ({
        stage: "preparing",
        acceptedAt: now,
        events: log(o, { at: now, kind: "staff", label: "Pre-order started early", detail: "Guest sees “Preparing”" }),
      }));
    },

    cancel: (id, reason) => {
      const now = Date.now();
      const o = find(id);
      if (!o) return;
      patch(id, (x) => ({
        stage: "cancelled",
        cancelledAt: now,
        events: log(
          x,
          { at: now, kind: "staff", label: `Cancelled · ${reason}` },
          {
            at: now,
            kind: "notify",
            label: "Guest notified · cancelled",
            detail: x.paid ? `Order ${x.id} was cancelled. ${formatINR(x.total)} is on its way back to you.` : `Order ${x.id} was cancelled.`,
          },
        ),
      }));
      if (o.runnerId) set((s) => ({ runners: s.runners.map((r) => (r.id === o.runnerId ? { ...r, status: "free", orderId: undefined } : r)) }));
      get().toast({ tone: "error", title: `${o.token} cancelled`, detail: o.paid ? `Refund of ${formatINR(o.total)} started.` : "No payment was taken." });
      set({ selectedId: null });
    },

    resolveIssue: (id) => {
      const now = Date.now();
      patch(id, (o) => ({
        issue: undefined,
        events: log(o, { at: now, kind: "staff", label: "Issue resolved", detail: "Guest told it's sorted" }),
      }));
    },

    setRunnerStatus: (runnerId, status) =>
      set((s) => ({ runners: s.runners.map((r) => (r.id === runnerId && r.status !== "delivering" ? { ...r, status } : r)) })),

    toggleStock: (productId) => {
      const on = !get().stock[productId];
      set((s) => ({ stock: { ...s.stock, [productId]: on } }));
      const p = getProduct(productId);
      get().toast({
        tone: "neutral",
        title: `${p?.name ?? productId} ${on ? "back on the menu" : "marked sold out"}`,
        detail: on ? "Guests can order it again." : "Hidden from new orders in the app.",
      });
    },

    setAccepting: (accepting) => {
      set({ accepting });
      get().toast({
        tone: accepting ? "success" : "neutral",
        title: accepting ? `Counter ${COUNTER_NO} is taking orders` : `New orders paused at Counter ${COUNTER_NO}`,
        detail: accepting ? undefined : "Guests see “Kitchen is busy, try again in a few minutes”. Orders on the board still need finishing.",
      });
    },
    setSimulate: (simulate) => set({ simulate, lastArrivalAt: Date.now() }),

    select: (selectedId) => set({ selectedId }),
    setScanOpen: (scanOpen, target = null) => set({ scanOpen, scanTarget: scanOpen ? target : null }),
    setHistoryOpen: (historyOpen) => set({ historyOpen }),
    setQuery: (query) => set({ query }),
    setFulfilmentFilter: (fulfilmentFilter) => set({ fulfilmentFilter }),
    setScreenFilter: (screenFilter) => set({ screenFilter }),
    setTheme: (theme) => set({ theme }),
    toast: (t) => {
      const id = uid("t");
      set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
      setTimeout(() => get().dismissToast(id), t.undo ? 7000 : 5000);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    resetBoard: () => set({ ...initial(Date.now()), selectedId: null, toasts: [] }),
  };
});
