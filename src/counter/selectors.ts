/* Pure helpers for the counter board: urgency, columns, attention list, batch prep. */
import { useEffect, useState } from "react";
import type { CounterOrder, ScreenShow } from "./types";
import type { FulfilmentFilter } from "./store";
import { RELEASE_LEAD_MS } from "./seed";

const MIN = 60_000;

/** Re-render every `ms` with the wall clock (the counter runs on real time). */
export function useTick(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export type Urgency = "ok" | "soon" | "late";

export interface Clock {
  /** What the timer measures, e.g. "Waiting", "Prep", "Uncollected". */
  label: string;
  /** Elapsed or remaining ms, depending on `countdown`. */
  ms: number;
  countdown: boolean;
  urgency: Urgency;
  /** Short reason shown when not ok. */
  reason?: string;
  /** 0..1 progress toward target (prep), for the card's bar. */
  progress?: number;
}

/** The single timer that matters for an order at its current stage. */
export function orderClock(o: CounterOrder, now: number): Clock {
  switch (o.stage) {
    case "unpaid": {
      const left = (o.qrExpiresAt ?? now) - now;
      return {
        label: left > 0 ? "QR expires" : "QR expired",
        ms: Math.max(0, left),
        countdown: true,
        urgency: left <= 0 ? "late" : left < 60_000 ? "soon" : "ok",
        reason: left <= 0 ? "Payment QR expired" : left < 60_000 ? "Payment QR about to expire" : undefined,
      };
    }
    case "scheduled": {
      const left = (o.scheduledFor ?? now) - RELEASE_LEAD_MS - now;
      return { label: "Releases in", ms: Math.max(0, left), countdown: true, urgency: "ok" };
    }
    case "new": {
      const waited = now - (o.releasedAt ?? o.placedAt);
      return {
        label: "Waiting",
        ms: waited,
        countdown: false,
        urgency: waited > 4 * MIN ? "late" : waited > 2 * MIN ? "soon" : "ok",
        reason: waited > 2 * MIN ? "Not accepted yet" : undefined,
      };
    }
    case "preparing": {
      const spent = now - (o.acceptedAt ?? now);
      const ratio = spent / o.prepTargetMs;
      return {
        label: "Prep",
        ms: spent,
        countdown: false,
        urgency: ratio > 1.5 ? "late" : ratio > 1 ? "soon" : "ok",
        reason: ratio > 1 ? `Over the ${Math.round(o.prepTargetMs / MIN)} min prep target` : undefined,
        progress: Math.min(1, ratio),
      };
    }
    case "ready": {
      const waited = now - (o.readyAt ?? now);
      if (o.fulfilment === "seat") {
        return {
          label: "Needs runner",
          ms: waited,
          countdown: false,
          urgency: waited > 3 * MIN ? "late" : waited > 90_000 ? "soon" : "ok",
          reason: waited > 90_000 ? "Getting cold. No runner assigned" : undefined,
        };
      }
      return {
        label: "Uncollected",
        ms: waited,
        countdown: false,
        urgency: waited > 8 * MIN ? "late" : waited > 4 * MIN ? "soon" : "ok",
        reason: waited > 4 * MIN ? "Guest hasn't come to collect" : undefined,
      };
    }
    case "out": {
      const gone = now - (o.outAt ?? now);
      return {
        label: "On the way",
        ms: gone,
        countdown: false,
        urgency: gone > 7 * MIN ? "late" : gone > 4 * MIN ? "soon" : "ok",
        reason: gone > 4 * MIN ? "Delivery taking long" : undefined,
      };
    }
    default:
      return { label: "", ms: 0, countdown: false, urgency: "ok" };
  }
}

/** "4:07" or "12m" (≥10 min). */
export function formatTimer(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m >= 10) return `${m}m`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function matchesQuery(o: CounterOrder, q: string): boolean {
  const t = q.trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return true;
  return (
    o.token.toLowerCase().includes(t) ||
    o.id.toLowerCase().includes(t) ||
    o.seat.toLowerCase() === t ||
    o.guest.name.toLowerCase().replace(/\s+/g, "").includes(t)
  );
}

export function applyFilters(orders: CounterOrder[], f: FulfilmentFilter, screen: string | null, q: string) {
  return orders.filter((o) => (f === "all" || o.fulfilment === f) && (!screen || o.screen === screen) && matchesQuery(o, q));
}

const URGENCY_RANK: Record<Urgency, number> = { late: 0, soon: 1, ok: 2 };

/** Oldest-first within a column, but anything late floats to the top. */
export function sortForColumn(list: CounterOrder[], now: number) {
  return [...list].sort((a, b) => {
    const ua = URGENCY_RANK[orderClock(a, now).urgency];
    const ub = URGENCY_RANK[orderClock(b, now).urgency];
    if (ua !== ub) return ua - ub;
    return a.placedAt - b.placedAt;
  });
}

export interface Attention {
  order: CounterOrder;
  urgency: Exclude<Urgency, "ok">;
  reason: string;
}

export function attentionList(orders: CounterOrder[], now: number): Attention[] {
  const out: Attention[] = [];
  for (const o of orders) {
    if (o.stage === "done" || o.stage === "cancelled" || o.stage === "scheduled") {
      if (o.issue && o.stage === "done") out.push({ order: o, urgency: "late", reason: o.issue });
      continue;
    }
    if (o.issue) {
      out.push({ order: o, urgency: "late", reason: o.issue });
      continue;
    }
    const c = orderClock(o, now);
    if (c.urgency !== "ok" && c.reason) out.push({ order: o, urgency: c.urgency, reason: c.reason });
  }
  return out.sort((a, b) => (a.urgency === b.urgency ? a.order.placedAt - b.order.placedAt : a.urgency === "late" ? -1 : 1));
}

export interface BatchLine {
  key: string;
  productId: string;
  name: string;
  summary: string;
  quantity: number;
  icon: CounterOrder["items"][number]["icon"];
  tokens: string[];
}

/** What to make right now: unpacked items across Incoming + Preparing, grouped by product + options. */
export function batchPrep(orders: CounterOrder[]): BatchLine[] {
  const map = new Map<string, BatchLine>();
  for (const o of orders) {
    if (o.stage !== "new" && o.stage !== "preparing") continue;
    for (const it of o.items) {
      if (it.packed) continue;
      const key = `${it.productId}|${it.summary}`;
      const cur = map.get(key);
      if (cur) {
        cur.quantity += it.quantity;
        if (!cur.tokens.includes(o.token)) cur.tokens.push(o.token);
      } else {
        map.set(key, { key, productId: it.productId, name: it.name, summary: it.summary, quantity: it.quantity, icon: it.icon, tokens: [o.token] });
      }
    }
  }
  return [...map.values()].sort((a, b) => b.quantity - a.quantity);
}

export type ShowPhase = "interval" | "soon" | "later" | "over";

export function showPhase(s: ScreenShow, now: number): { phase: ShowPhase; ms: number } {
  if (now >= s.intervalEnd) return { phase: "over", ms: 0 };
  if (now >= s.intervalStart) return { phase: "interval", ms: s.intervalEnd - now };
  const until = s.intervalStart - now;
  return { phase: until <= 15 * MIN ? "soon" : "later", ms: until };
}

export function stageLabel(o: CounterOrder): string {
  switch (o.stage) {
    case "unpaid":
      return "Pay at counter";
    case "scheduled":
      return "Interval pre-order";
    case "new":
      return "New";
    case "preparing":
      return "Preparing";
    case "ready":
      return o.fulfilment === "seat" ? "Ready · needs runner" : "Ready for pickup";
    case "out":
      return "On the way";
    case "done":
      return o.fulfilment === "seat" ? "Delivered" : "Collected";
    case "cancelled":
      return "Cancelled";
  }
}

/** What the guest's order screen says right now (mirrors the customer app's statuses). */
export function guestSees(o: CounterOrder): string {
  switch (o.stage) {
    case "unpaid":
      return "Awaiting payment · showing a QR to pay at the counter";
    case "scheduled":
      return "Scheduled for interval";
    case "new":
      return "Order placed";
    case "preparing":
      return "Preparing";
    case "ready":
      return o.fulfilment === "seat" ? "Preparing (almost done)" : "Ready for pickup";
    case "out":
      return "On the way to your seat";
    case "done":
      return o.fulfilment === "seat" ? "Delivered" : "Collected";
    case "cancelled":
      return "Cancelled";
  }
}
