/* Simulated payment instruments: UPI apps, saved card, wallet (balance derived from orders). */
import type { Order } from "@/types";

export type UpiAppId = "gpay" | "phonepe" | "paytm" | "bhim";

/** Generic monogram badges in palette colours (not brand logos). Static colours so they don't flip. */
export const UPI_APPS: { id: UpiAppId; name: string; mono: string; badge: string }[] = [
  { id: "gpay", name: "GPay", mono: "G", badge: "bg-navy-900 text-ivory-50" },
  { id: "phonepe", name: "PhonePe", mono: "Pe", badge: "bg-gold-500 text-navy-950" },
  { id: "paytm", name: "Paytm", mono: "P", badge: "bg-ivory-100 text-navy-900 ring-1 ring-inset ring-navy-900/15" },
  { id: "bhim", name: "BHIM", mono: "B", badge: "bg-navy-800 text-gold-300" },
];

export const SAVED_CARD = { network: "Visa", bank: "HDFC Bank", last4: "4242", expiry: "08/28" };

export const WALLET_NAME = "Allu Wallet";
/** Starting wallet balance (₹). Spending is derived from wallet-paid orders, so it survives reloads. */
const WALLET_START = 1500;

export function walletBalance(orders: Order[]): number {
  const spent = orders
    .filter((o) => o.paymentMethod === "wallet" && o.paidAt && !o.cancelledAt && !o.seeded)
    .reduce((sum, o) => sum + o.totals.total, 0);
  return Math.max(0, WALLET_START - spent);
}

/** Simulated random decline rate for online payments. 0 by default: failures only via the demo toggle. */
export const RANDOM_FAILURE_RATE = 0;

const UPI_KEY = "cineflow:upi-app";

export function readUpiApp(): UpiAppId {
  try {
    const v = localStorage.getItem(UPI_KEY);
    if (v && UPI_APPS.some((a) => a.id === v)) return v as UpiAppId;
  } catch {
    /* storage unavailable */
  }
  return "gpay";
}

export function saveUpiApp(id: UpiAppId): void {
  try {
    localStorage.setItem(UPI_KEY, id);
  } catch {
    /* storage unavailable */
  }
}

export function upiAppName(id: UpiAppId): string {
  return UPI_APPS.find((a) => a.id === id)?.name ?? "UPI";
}
