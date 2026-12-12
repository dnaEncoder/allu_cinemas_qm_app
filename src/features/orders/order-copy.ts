/* Orders feature: copy + small pure helpers shared by the Orders tab, the
   ticket screen and the Help sheet. All times are app-time ms. */
import type { Order, OrderLine, OrderStatus, PaymentMethod } from "@/types";
import { formatClock, formatINR, formatMinutes, pluralise } from "@/lib/format";
import { getQueueInfo } from "@/store/selectors";

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "Card",
  wallet: "Wallet",
  counter: "Cash at counter",
};

/** "under a minute" / "about 4 min" */
export function aboutMinutes(ms: number): string {
  const m = formatMinutes(ms);
  return m === "under a minute" ? m : `about ${m}`;
}

/** Statuses where cancelling is still allowed (before the kitchen starts). Mirrors `cancelOrder`. */
export const CANCELLABLE: OrderStatus[] = ["awaiting_payment", "scheduled", "placed", "expired"];

export function isCancellable(status: OrderStatus | null): boolean {
  return status != null && CANCELLABLE.includes(status);
}

/** "Counter 3" or "Seat G12". */
export function whereShort(order: Order): string {
  return order.fulfilment === "seat" ? `Seat ${order.seatLabel}` : `Counter ${order.counter}`;
}

/** "Screen 1 · Seat G12" (falls back to "Seat G12"). */
export function seatLong(order: Order): string {
  return order.screen ? `${order.screen} · Seat ${order.seatLabel}` : `Seat ${order.seatLabel}`;
}

/** "Classic Popcorn Combo, Kulfi Stick +1 more" */
export function itemsSummary(items: OrderLine[], max = 2): string {
  const named = items.slice(0, max).map((l) => (l.quantity > 1 ? `${l.quantity} × ${l.name}` : l.name));
  const rest = items.length - max;
  return rest > 0 ? `${named.join(", ")} +${rest} more` : named.join(", ");
}

/** Queue line: "3 orders ahead of you at Counter 3" / "You're next at Counter 3". */
export function queueLine(order: Order, now: number): string {
  const q = getQueueInfo(order, now);
  if (!q.label) return "";
  return order.fulfilment === "seat" ? `${q.label} in the kitchen` : `${q.label} at Counter ${order.counter}`;
}

/** Whether the money actually moved (for refund copy). */
export function wasCharged(order: Order): boolean {
  return order.paidAt != null && order.paymentMethod !== "counter";
}

/** The headline + supporting line under the ticket. */
export function statusBrief(order: Order, status: OrderStatus, now: number): { title: string; body: string } {
  const c = order.counter;
  switch (status) {
    case "awaiting_payment":
      return {
        title: `Pay at Counter ${c} to start`,
        body: "Show your payment QR at the counter. The kitchen starts the moment you pay.",
      };
    case "scheduled":
      return {
        title: order.prepStartAt ? `Kitchen starts at ${formatClock(order.prepStartAt)}` : "Scheduled for the interval",
        body: order.readyAt
          ? `Timed to be hot and ready at ${formatClock(order.readyAt)}, as the interval begins. We'll buzz you.`
          : "Timed to be ready as the interval begins. We'll buzz you.",
      };
    case "placed":
      return {
        title: queueLine(order, now) || "Order received",
        body: "Your order is in the queue. The kitchen picks it up in a moment.",
      };
    case "preparing": {
      const left = order.readyAt ? order.readyAt - now : 0;
      return {
        title: queueLine(order, now) || "Being prepared",
        body:
          order.fulfilment === "seat"
            ? `The kitchen is on it, ${aboutMinutes(left)} to go. Then it comes straight to ${order.seatLabel}.`
            : `The kitchen is on it, ${aboutMinutes(left)} to go. We'll buzz you when it's ready.`,
      };
    }
    case "ready":
      return {
        title: `Show this at Counter ${c}`,
        body: `Tell staff token ${order.token}, or tap the QR so they can scan it.`,
      };
    case "on_the_way": {
      const left = order.deliveredAt ? order.deliveredAt - now : 0;
      return {
        title: `On its way to ${order.seatLabel}`,
        body: `A runner is bringing it to ${seatLong(order)}, ${aboutMinutes(left)} away. Stay seated, we'll find you.`,
      };
    }
    case "collected":
      return { title: "Enjoy the show", body: `Collected at ${formatClock(order.collectedAt ?? now)} from Counter ${c}.` };
    case "delivered":
      return {
        title: "Enjoy the show",
        body: `Delivered to ${order.seatLabel} at ${formatClock(order.collectedAt ?? order.deliveredAt ?? now)}.`,
      };
    case "expired":
      return {
        title: "Your payment QR expired",
        body: "It wasn't paid in time, so nothing was charged and the kitchen never started. Get a fresh QR to try again.",
      };
    case "cancelled":
      return {
        title: "Order cancelled",
        body: wasCharged(order)
          ? `${formatINR(order.totals.total)} is on its way back to your ${PAYMENT_LABEL[order.paymentMethod]}, usually in 3 to 5 working days.`
          : `Nothing was charged.${order.pointsRedeemed > 0 || order.voucherId ? " Your points and vouchers are back in your account." : ""}`,
      };
  }
}

/** Polite announcement when the status changes (aria-live). */
export function statusAnnouncement(order: Order, status: OrderStatus): string {
  switch (status) {
    case "ready":
      return `Token ${order.token} is ready. Show this at Counter ${order.counter}.`;
    case "on_the_way":
      return `Token ${order.token} is on its way to ${order.seatLabel}.`;
    case "preparing":
      return `Token ${order.token} is being prepared.`;
    case "collected":
      return `Token ${order.token} collected. Enjoy the show.`;
    case "delivered":
      return `Token ${order.token} delivered. Enjoy the show.`;
    case "expired":
      return "Your payment QR expired. Nothing was charged.";
    case "cancelled":
      return `Order ${order.id} cancelled.`;
    case "scheduled":
      return `Token ${order.token} is scheduled for the interval.`;
    case "placed":
      return `Token ${order.token} placed.`;
    case "awaiting_payment":
      return `Token ${order.token} is waiting for payment at Counter ${order.counter}.`;
  }
}

/** "3 items · ₹1,265" */
export function itemsAndTotal(order: Order): string {
  return `${pluralise(order.totals.itemCount, "item")} · ${formatINR(order.totals.total)}`;
}
