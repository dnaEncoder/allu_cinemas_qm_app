/* Counter dashboard (staff side). Self-contained UI exploration: its own order model,
   driven by staff actions rather than the customer app's kitchen timer. */
import type { PaymentMethod, ProductIconKey } from "@/types";

/**
 * Where an order sits on the counter board.
 * unpaid → (payment) → preparing
 * scheduled → (interval release) → new → preparing → ready → [pickup] done
 *                                                        → [seat] out → done
 */
export type Stage = "unpaid" | "scheduled" | "new" | "preparing" | "ready" | "out" | "done" | "cancelled";

export interface CounterItem {
  key: string;
  productId: string;
  name: string;
  /** "Large · Salted · Coke" */
  summary: string;
  quantity: number;
  veg: boolean;
  icon: ProductIconKey;
  packed: boolean;
}

export type EventKind = "app" | "staff" | "notify" | "issue" | "pay";

export interface CounterEvent {
  at: number;
  kind: EventKind;
  label: string;
  /** Second line, e.g. the exact notification text the guest received. */
  detail?: string;
}

export interface Guest {
  name: string;
  /** Masked, e.g. "+91 98••• ••421" */
  phone: string;
  tier: "Blue" | "Gold" | "Grandeur" | "Legacy";
}

export interface ScreenShow {
  screen: string;
  movie: string;
  intervalStart: number;
  intervalEnd: number;
}

export interface CounterOrder {
  id: string;
  token: string;
  guest: Guest;
  fulfilment: "pickup" | "seat";
  screen: string;
  /** "G12" */
  seat: string;
  payment: PaymentMethod;
  /** UPI app or card network, for the detail panel. */
  paymentVia?: string;
  paid: boolean;
  total: number;
  items: CounterItem[];
  note?: string;
  stage: Stage;
  /** Prep target in ms (slowest item). */
  prepTargetMs: number;
  placedAt: number;
  scheduledFor?: number;
  /** When an interval pre-order dropped onto the board (its wait clock starts here). */
  releasedAt?: number;
  qrExpiresAt?: number;
  acceptedAt?: number;
  readyAt?: number;
  /** Last time the guest was pinged (ready / on the way / nudge). */
  notifiedAt?: number;
  /** Guest opened the notification (simulated read receipt). */
  seenAt?: number;
  nudges: number;
  runnerId?: string;
  outAt?: number;
  doneAt?: number;
  cancelledAt?: number;
  /** Open issue raised by the guest from the app's Help sheet. */
  issue?: string;
  events: CounterEvent[];
}

export interface Runner {
  id: string;
  name: string;
  status: "free" | "delivering" | "break";
  orderId?: string;
}

export interface CounterToast {
  id: string;
  tone: "neutral" | "success" | "notify" | "new" | "error";
  title: string;
  detail?: string;
  undo?: () => void;
}
