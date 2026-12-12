import type { CartTotals, Order, OrderLine, Selections } from "@/types";
import { getProduct } from "@/data/products";
import { TAX_RATE, THEATRE } from "@/data/session";
import { pointsForOrder } from "@/data/rewards";
import { describeSelections, lineKeyFor, unitPriceFor } from "@/lib/options";

const DAY = 86_400_000;
const MIN = 60_000;

function line(productId: string, selections: Selections, quantity: number): OrderLine | null {
  const p = getProduct(productId);
  if (!p) return null;
  return {
    key: lineKeyFor(productId, selections),
    productId,
    name: p.name,
    selections,
    summary: describeSelections(p, selections),
    quantity,
    unitPrice: unitPriceFor(p, selections),
    image: p.image,
    icon: p.icon,
    veg: p.veg,
  };
}

function totalsFor(items: OrderLine[]): CartTotals {
  const subtotal = items.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const tax = Math.round(subtotal * TAX_RATE);
  return {
    itemCount: items.reduce((n, l) => n + l.quantity, 0),
    subtotal,
    tax,
    deliveryFee: 0,
    voucherDiscount: 0,
    promoDiscount: 0,
    pointsDiscount: 0,
    discount: 0,
    total: subtotal + tax,
    prepMinutes: Math.max(...items.map((l) => getProduct(l.productId)?.prepMinutes ?? 0)),
  };
}

function pastOrder(
  id: string,
  token: string,
  placedAt: number,
  screen: string,
  seat: string,
  lines: (OrderLine | null)[],
  method: Order["paymentMethod"],
): Order {
  const items = lines.filter((l): l is OrderLine => l !== null);
  const totals = totalsFor(items);
  return {
    id,
    token,
    items,
    totals,
    paymentMethod: method,
    fulfilment: "pickup",
    schedule: "asap",
    counter: THEATRE.counter,
    seatLabel: seat,
    screen,
    acceptMs: MIN,
    prepMs: totals.prepMinutes * MIN,
    deliveryMs: 4 * MIN,
    placedAt,
    paidAt: placedAt,
    prepStartAt: placedAt + MIN,
    readyAt: placedAt + (1 + totals.prepMinutes) * MIN,
    collectedAt: placedAt + (3 + totals.prepMinutes) * MIN,
    settledAt: placedAt + (3 + totals.prepMinutes) * MIN,
    readyAnnouncedAt: placedAt + (1 + totals.prepMinutes) * MIN,
    pointsEarned: pointsForOrder(totals.total),
    pointsRedeemed: 0,
    seeded: true,
  };
}

const usual: Selections = { size: ["large"], flavour: ["salted"], drink: ["coke"], extras: [] };

/** Two past orders so Orders/history and "Your usual" have content on first run. */
export function seedOrders(now: number): Order[] {
  return [
    pastOrder("CF30418", "A214", now - 6 * DAY, "Screen 2", "H7", [
      line("classic-popcorn-combo", usual, 1),
      line("loaded-cheese-fries", {}, 1),
    ], "upi"),
    pastOrder("CF27755", "A087", now - 20 * DAY, "Screen 3", "D4", [
      line("classic-popcorn-combo", usual, 1),
      line("kulfi-stick", {}, 1),
      line("bottled-water", {}, 1),
    ], "card"),
  ];
}
