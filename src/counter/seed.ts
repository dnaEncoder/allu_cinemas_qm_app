/* Mock data for the counter dashboard: a believable interval rush across four screens.
   Everything is relative to the moment the dashboard loads, so it always looks live. */
import { PRODUCTS, getProduct } from "@/data/products";
import { THEATRE } from "@/data/session";
import { defaultSelections, describeSelections, unitPriceFor } from "@/lib/options";
import type { Selections } from "@/types";
import type { CounterItem, CounterOrder, Guest, Runner, ScreenShow, Stage } from "./types";

const MIN = 60_000;
const SEC = 1000;

export const COUNTER_NO = THEATRE.counter;
export const QR_VALID_MS = 5 * MIN;
/** Interval pre-orders drop onto the board this long before the interval starts. */
export const RELEASE_LEAD_MS = 10 * MIN;

export function buildShows(now: number): ScreenShow[] {
  return [
    { screen: "Screen 2", movie: "Devara Part 1", intervalStart: now - 4 * MIN, intervalEnd: now + 11 * MIN },
    { screen: "Screen 1", movie: "Kalki 2898 AD", intervalStart: now + 13.5 * MIN, intervalEnd: now + 28.5 * MIN },
    { screen: "Screen 3", movie: "Inside Out 2", intervalStart: now + 31 * MIN, intervalEnd: now + 46 * MIN },
    { screen: "Screen 4", movie: "The Garfield Movie", intervalStart: now + 52 * MIN, intervalEnd: now + 67 * MIN },
  ];
}

export function buildRunners(): Runner[] {
  return [
    { id: "r1", name: "Ravi", status: "free" },
    { id: "r2", name: "Sana", status: "free" },
    { id: "r3", name: "Kiran", status: "break" },
  ];
}

const GUESTS: Guest[] = [
  { name: "Priya Reddy", phone: "+91 98••• ••421", tier: "Gold" },
  { name: "Arjun Rao", phone: "+91 90••• ••118", tier: "Blue" },
  { name: "Meera Iyer", phone: "+91 77••• ••903", tier: "Grandeur" },
  { name: "Rahul Varma", phone: "+91 99••• ••260", tier: "Blue" },
  { name: "Sneha Kapoor", phone: "+91 81••• ••774", tier: "Gold" },
  { name: "Vikram Naidu", phone: "+91 94••• ••035", tier: "Legacy" },
  { name: "Ananya Das", phone: "+91 70••• ••652", tier: "Blue" },
  { name: "Karthik S", phone: "+91 88••• ••317", tier: "Gold" },
  { name: "Divya Menon", phone: "+91 96••• ••489", tier: "Blue" },
  { name: "Farhan Ali", phone: "+91 63••• ••206", tier: "Grandeur" },
  { name: "Lakshmi P", phone: "+91 91••• ••558", tier: "Blue" },
  { name: "Rohan Gupta", phone: "+91 85••• ••941", tier: "Gold" },
  { name: "Ishita Jain", phone: "+91 98••• ••073", tier: "Blue" },
  { name: "Sai Teja", phone: "+91 79••• ••612", tier: "Blue" },
  { name: "Nikhil Chowdary", phone: "+91 93••• ••385", tier: "Gold" },
];

const UPI_APPS = ["GPay", "PhonePe", "Paytm", "BHIM"];
const CARDS = ["Visa ••4417", "Mastercard ••0921", "RuPay ••3380"];

type LineSpec = [productId: string, quantity?: number, selections?: Selections];

function line([productId, quantity = 1, selections]: LineSpec, i: number): { item: CounterItem; price: number; prepMin: number } {
  const p = getProduct(productId)!;
  const sel = selections ?? defaultSelections(p);
  return {
    item: {
      key: `${productId}-${i}`,
      productId,
      name: p.name,
      summary: describeSelections(p, sel),
      quantity,
      veg: p.veg,
      icon: p.icon,
      packed: false,
    },
    price: unitPriceFor(p, sel) * quantity,
    prepMin: p.prepMinutes,
  };
}

let tokenSeq = 140;
let idSeq = 48200;
export function nextToken(): string {
  tokenSeq = tokenSeq >= 998 ? 101 : tokenSeq + 1 + Math.floor(Math.random() * 3);
  return `A${tokenSeq}`;
}
export function nextOrderId(): string {
  idSeq += 1 + Math.floor(Math.random() * 40);
  return `CF${idSeq}`;
}

interface Spec {
  lines: LineSpec[];
  guest: number;
  fulfilment: "pickup" | "seat";
  screen: string;
  seat: string;
  stage: Stage;
  payment?: "upi" | "card" | "wallet" | "counter";
  /** Minutes ago the order was placed. */
  placedAgo: number;
  acceptedAgo?: number;
  readyAgo?: number;
  outAgo?: number;
  doneAgo?: number;
  packed?: number;
  scheduledFor?: number;
  qrLeftSec?: number;
  note?: string;
  issue?: string;
  runnerId?: string;
  seen?: boolean;
  nudges?: number;
}

export function makeOrder(spec: Spec, now: number): CounterOrder {
  const built = spec.lines.map(line);
  const items = built.map((b, i) => ({ ...b.item, packed: i < (spec.packed ?? 0) || ["ready", "out", "done"].includes(spec.stage) }));
  const subtotal = built.reduce((s, b) => s + b.price, 0);
  const fee = spec.fulfilment === "seat" ? 30 : 0;
  const total = Math.round(subtotal * 1.05) + fee;
  const payment = spec.payment ?? "upi";
  const paid = spec.stage !== "unpaid" && !(payment === "counter" && spec.stage === "scheduled");
  const placedAt = now - spec.placedAgo * MIN;
  const guest = GUESTS[spec.guest % GUESTS.length];
  const token = nextToken();
  const o: CounterOrder = {
    id: nextOrderId(),
    token,
    guest,
    fulfilment: spec.fulfilment,
    screen: spec.screen,
    seat: spec.seat,
    payment,
    paymentVia:
      payment === "upi" ? UPI_APPS[spec.guest % UPI_APPS.length] : payment === "card" ? CARDS[spec.guest % CARDS.length] : payment === "wallet" ? "CineFlow wallet" : undefined,
    paid,
    total,
    items,
    note: spec.note,
    stage: spec.stage,
    prepTargetMs: Math.max(...built.map((b) => b.prepMin)) * MIN,
    placedAt,
    scheduledFor: spec.scheduledFor,
    qrExpiresAt: spec.qrLeftSec != null ? now + spec.qrLeftSec * SEC : undefined,
    acceptedAt: spec.acceptedAgo != null ? now - spec.acceptedAgo * MIN : undefined,
    readyAt: spec.readyAgo != null ? now - spec.readyAgo * MIN : undefined,
    outAt: spec.outAgo != null ? now - spec.outAgo * MIN : undefined,
    doneAt: spec.doneAgo != null ? now - spec.doneAgo * MIN : undefined,
    runnerId: spec.runnerId,
    issue: spec.issue,
    nudges: spec.nudges ?? 0,
    events: [],
  };

  // Reconstruct a plausible history so the detail panel's timeline is populated.
  const ev = o.events;
  ev.push({
    at: placedAt,
    kind: "app",
    label: o.scheduledFor ? "Pre-ordered in the app for the interval" : "Placed in the app",
    detail: `${o.fulfilment === "seat" ? `Seat delivery · ${o.screen} · Seat ${o.seat}` : `Pickup at Counter ${COUNTER_NO}`}`,
  });
  if (paid) ev.push({ at: placedAt + 4 * SEC, kind: "pay", label: `Paid online · ${o.paymentVia ?? "UPI"}` });
  if (o.acceptedAt) ev.push({ at: o.acceptedAt, kind: "staff", label: "Accepted · prep started", detail: "Guest sees “Preparing”" });
  if (o.readyAt) {
    ev.push({ at: o.readyAt, kind: "staff", label: "Marked ready" });
    if (o.fulfilment === "pickup") {
      o.notifiedAt = o.readyAt;
      ev.push(readyNotice(o, o.readyAt));
    }
  }
  if (o.outAt) {
    o.notifiedAt = o.outAt;
    ev.push({ at: o.outAt, kind: "staff", label: `Out with ${runnerName(o.runnerId)}` });
    ev.push(onTheWayNotice(o, o.outAt));
  }
  if (spec.seen && o.notifiedAt) {
    o.seenAt = o.notifiedAt + 25 * SEC;
    ev.push({ at: o.seenAt, kind: "app", label: "Guest opened the notification" });
  }
  for (let n = 1; n <= o.nudges; n++) {
    const at = (o.readyAt ?? now) + n * 3 * MIN;
    ev.push(nudgeNotice(o, at));
  }
  if (o.issue) ev.push({ at: (o.doneAt ?? now) - 40 * SEC, kind: "issue", label: "Guest reported a problem", detail: o.issue });
  if (o.doneAt)
    ev.push({ at: o.doneAt, kind: "staff", label: o.fulfilment === "seat" ? "Delivered to seat" : "Handed over at the counter" });
  ev.sort((a, b) => a.at - b.at);
  return o;
}

const RUNNER_NAMES: Record<string, string> = { r1: "Ravi", r2: "Sana", r3: "Kiran" };
export function runnerName(id?: string): string {
  return (id && RUNNER_NAMES[id]) || "a runner";
}

/* The exact copy the customer app shows (kept identical to OrderWatcher). */
export function readyNotice(o: CounterOrder, at: number) {
  return {
    at,
    kind: "notify" as const,
    label: "Guest notified · ready",
    detail: `Token ${o.token} is ready. Collect it at Counter ${COUNTER_NO}. Show your token or QR.`,
  };
}
export function onTheWayNotice(o: CounterOrder, at: number) {
  return {
    at,
    kind: "notify" as const,
    label: "Guest notified · on the way",
    detail: `Token ${o.token} is on the way. Heading to seat ${o.seat} now.`,
  };
}
export function nudgeNotice(o: CounterOrder, at: number) {
  return {
    at,
    kind: "notify" as const,
    label: "Reminder sent",
    detail: `Token ${o.token} is still waiting at Counter ${COUNTER_NO}. We'll keep it warm for you.`,
  };
}

export function seedOrders(now: number, shows: ScreenShow[]): CounterOrder[] {
  const s1 = shows.find((s) => s.screen === "Screen 1")!;
  const s3 = shows.find((s) => s.screen === "Screen 3")!;
  const specs: Spec[] = [
    // Incoming
    { lines: [["interval-combo-for-2"], ["chicken-nuggets"]], guest: 0, fulfilment: "seat", screen: "Screen 2", seat: "H7", stage: "new", placedAgo: 0.4 },
    { lines: [["classic-popcorn-combo", 2]], guest: 1, fulfilment: "pickup", screen: "Screen 2", seat: "C3", stage: "new", placedAgo: 2.6, note: "No ice in one Coke please" },
    { lines: [["nachos-combo"], ["coke"]], guest: 3, fulfilment: "pickup", screen: "Screen 2", seat: "K14", stage: "unpaid", payment: "counter", placedAgo: 3.2, qrLeftSec: 108 },
    { lines: [["caramel-popcorn"], ["cold-coffee"]], guest: 6, fulfilment: "pickup", screen: "Screen 1", seat: "E9", stage: "unpaid", payment: "counter", placedAgo: 4.6, qrLeftSec: 24 },
    // Preparing
    { lines: [["cheese-popcorn-combo"], ["brownie-sundae"]], guest: 2, fulfilment: "seat", screen: "Screen 2", seat: "F2", stage: "preparing", placedAgo: 5, acceptedAgo: 4.5, packed: 1 },
    { lines: [["classic-popcorn-combo"], ["veg-puff", 2], ["fresh-lime-soda"]], guest: 4, fulfilment: "pickup", screen: "Screen 2", seat: "J11", stage: "preparing", placedAgo: 9.5, acceptedAgo: 9, packed: 1, payment: "card" },
    { lines: [["loaded-cheese-fries"], ["coke", 2]], guest: 7, fulfilment: "pickup", screen: "Screen 2", seat: "B6", stage: "preparing", placedAgo: 2.2, acceptedAgo: 1.6 },
    { lines: [["salted-popcorn", 3], ["bottled-water", 3]], guest: 8, fulfilment: "seat", screen: "Screen 2", seat: "M1", stage: "preparing", placedAgo: 1.8, acceptedAgo: 1.1, packed: 1, payment: "wallet" },
    // Ready
    { lines: [["peri-peri-popcorn"], ["coke"]], guest: 5, fulfilment: "pickup", screen: "Screen 2", seat: "D10", stage: "ready", placedAgo: 14, acceptedAgo: 13, readyAgo: 9.5, seen: true, nudges: 1 },
    { lines: [["classic-popcorn-combo"]], guest: 9, fulfilment: "pickup", screen: "Screen 2", seat: "G4", stage: "ready", placedAgo: 7, acceptedAgo: 6.5, readyAgo: 1.2, seen: true },
    { lines: [["chicken-hot-dog"], ["cold-coffee"]], guest: 10, fulfilment: "seat", screen: "Screen 2", seat: "L8", stage: "ready", placedAgo: 8, acceptedAgo: 7.5, readyAgo: 1.6 },
    // On the way
    { lines: [["interval-combo-for-2"]], guest: 11, fulfilment: "seat", screen: "Screen 2", seat: "E15", stage: "out", placedAgo: 12, acceptedAgo: 11.5, readyAgo: 4, outAgo: 3, runnerId: "r1", seen: true },
    // Scheduled for Screen 1 / Screen 3 intervals
    { lines: [["interval-combo-for-2"], ["kulfi-stick", 2]], guest: 12, fulfilment: "seat", screen: "Screen 1", seat: "G12", stage: "scheduled", placedAgo: 32, scheduledFor: s1.intervalStart },
    { lines: [["classic-popcorn-combo", 2], ["chicken-puff"]], guest: 13, fulfilment: "pickup", screen: "Screen 1", seat: "A5", stage: "scheduled", placedAgo: 25, scheduledFor: s1.intervalStart },
    { lines: [["caramel-popcorn"], ["coke"]], guest: 14, fulfilment: "seat", screen: "Screen 1", seat: "J3", stage: "scheduled", placedAgo: 18, scheduledFor: s1.intervalStart },
    { lines: [["nachos-combo", 2]], guest: 3, fulfilment: "pickup", screen: "Screen 3", seat: "D4", stage: "scheduled", placedAgo: 11, scheduledFor: s3.intervalStart },
    // Done (history)
    { lines: [["classic-popcorn-combo"]], guest: 1, fulfilment: "pickup", screen: "Screen 2", seat: "A2", stage: "done", placedAgo: 22, acceptedAgo: 21, readyAgo: 16, doneAgo: 14, seen: true },
    { lines: [["salted-popcorn", 2]], guest: 4, fulfilment: "seat", screen: "Screen 2", seat: "C12", stage: "done", placedAgo: 19, acceptedAgo: 18.5, readyAgo: 14, outAgo: 13, doneAgo: 10, runnerId: "r2", seen: true },
    { lines: [["brownie-sundae"], ["cold-coffee"]], guest: 7, fulfilment: "pickup", screen: "Screen 2", seat: "H1", stage: "done", placedAgo: 15, acceptedAgo: 14, readyAgo: 10, doneAgo: 6, seen: true, issue: "Sundae was missing the spoon" },
  ];
  return specs.map((s) => makeOrder(s, now));
}

/* Random arrivals for the "incoming orders" simulator. */
const POPULAR: LineSpec[] = [
  ["classic-popcorn-combo"],
  ["interval-combo-for-2"],
  ["cheese-popcorn-combo"],
  ["nachos-combo"],
  ["salted-popcorn"],
  ["caramel-popcorn"],
  ["loaded-cheese-fries"],
  ["chicken-nuggets"],
  ["coke", 2],
  ["cold-coffee"],
  ["veg-puff", 2],
  ["brownie-sundae"],
];
const ROWS = "ABCDEFGHJKLM";

export function randomOrder(now: number, shows: ScreenShow[], available: Record<string, boolean>): CounterOrder {
  const pool = POPULAR.filter(([id]) => available[id] !== false);
  const n = 1 + Math.floor(Math.random() * 3);
  const lines: LineSpec[] = [];
  for (let i = 0; i < n; i++) {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!lines.some(([id]) => id === pick[0])) lines.push(pick);
  }
  // Most traffic comes from the screen that is on its interval.
  const live = shows.find((s) => now >= s.intervalStart && now < s.intervalEnd) ?? shows[0];
  const show = Math.random() < 0.75 ? live : shows[Math.floor(Math.random() * shows.length)];
  const atCounter = Math.random() < 0.2;
  return makeOrder(
    {
      lines,
      guest: Math.floor(Math.random() * GUESTS.length),
      fulfilment: Math.random() < 0.45 ? "seat" : "pickup",
      screen: show.screen,
      seat: `${ROWS[Math.floor(Math.random() * ROWS.length)]}${1 + Math.floor(Math.random() * 16)}`,
      stage: atCounter ? "unpaid" : "new",
      payment: atCounter ? "counter" : Math.random() < 0.7 ? "upi" : "card",
      placedAgo: 0,
      qrLeftSec: atCounter ? QR_VALID_MS / SEC : undefined,
    },
    now,
  );
}

/** Items the counter can switch off (they disappear from the app menu). */
export const STOCK_IDS = PRODUCTS.filter((p) =>
  ["classic-popcorn-combo", "cheese-popcorn-combo", "nachos-combo", "chicken-nuggets", "chicken-hot-dog", "brownie-sundae", "cold-coffee", "kulfi-stick"].includes(p.id),
).map((p) => p.id);
