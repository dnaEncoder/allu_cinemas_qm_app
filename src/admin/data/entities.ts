/* Real entities for the admin dataset, built from the guest app's data (plan §6.1).
   Capacities, interval position and roster are invented (JC, editable in Settings). */
import { MOVIES } from "@/data/movies";
import { PRODUCTS } from "@/data/products";
import { PROMOS } from "@/data/session";
import type { Product, ProductCategory, Selections } from "@/types";
import type { DayPart, DiscountDef, FilmClass, FilmDef, RosterBlock, ScreenDef, ScreenNo, TierId } from "./types";
import { WINDOW_DAYS } from "./calendar";

export const SCREENS: ScreenDef[] = [
  { id: 1, name: "Screen 1", seats: 240, movieId: "kalki-2898-ad" },
  { id: 2, name: "Screen 2", seats: 180, movieId: "devara-part-1" },
  { id: 3, name: "Screen 3", seats: 140, movieId: "inside-out-2" },
  { id: 4, name: "Screen 4", seats: 120, movieId: "the-garfield-movie" },
];

/** Opening offsets in days before today (plan §6.1 film history). */
const OPEN_OFFSET: Record<string, number> = {
  "the-garfield-movie": 88,
  "inside-out-2": 70,
  "devara-part-1": 45,
  "kalki-2898-ad": 24,
};
const FILM_CLASS: Record<string, FilmClass> = {
  "kalki-2898-ad": "blockbuster",
  "devara-part-1": "blockbuster",
  "inside-out-2": "family",
  "the-garfield-movie": "family",
};
const BASE_OCC: Record<string, number> = {
  "kalki-2898-ad": 0.6,
  "devara-part-1": 0.54,
  "inside-out-2": 0.52,
  "the-garfield-movie": 0.46,
};

/** Films in screen order. `openDay` is the day index (0..90) the film opened. */
export function filmDefs(days: string[]): (FilmDef & { openDay: number })[] {
  return SCREENS.map((s) => {
    const m = MOVIES.find((x) => x.id === s.movieId)!;
    const openDay = WINDOW_DAYS - 1 - OPEN_OFFSET[m.id];
    return {
      movieId: m.id,
      title: m.title,
      screen: s.id,
      filmClass: FILM_CLASS[m.id],
      runtimeMin: m.runtimeMin,
      openDate: days[openDay],
      openDay,
      baseOccupancy: BASE_OCC[m.id],
    };
  });
}

export const EARLIER_TITLES_LABEL = "Earlier titles";
export const EARLIER_RUNTIME_MIN = 150;

export function movieTitle(movieId: string | null): string {
  if (movieId == null) return EARLIER_TITLES_LABEL;
  return MOVIES.find((m) => m.id === movieId)?.title ?? movieId;
}
export function movieShort(movieId: string | null): string {
  if (movieId == null) return "Earlier";
  const t = movieTitle(movieId);
  return t.replace(/^The /, "").replace(/ 2898 AD$/, "").replace(/ Part 1$/, "").replace(/ Movie$/, "");
}

/** "7:30 PM" → minutes from midnight. */
export function parseShowtime(s: string): number {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(s.trim());
  if (!m) throw new Error(`Bad showtime ${s}`);
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  return h * 60 + Number(m[2]);
}

/** Showtimes (minutes) per screen, from the movie data. 13 shows a day. */
export function showtimesFor(screen: ScreenNo): number[] {
  const s = SCREENS.find((x) => x.id === screen)!;
  const m = MOVIES.find((x) => x.id === s.movieId)!;
  return m.showtimes.map(parseShowtime).sort((a, b) => a - b);
}

/** Interval start offset (JC): round(runtime × 0.52 / 5) × 5 minutes; 15 minutes long. */
export function intervalOffsetFor(runtimeMin: number): number {
  return Math.round((runtimeMin * 0.52) / 5) * 5;
}
export const INTERVAL_LEN_MIN = 15;
/** Counter releases interval pre-orders this long before the interval (counter RELEASE_LEAD_MS). */
export const RELEASE_LEAD_MIN = 10;
/** Interval order window opens this long before the interval. */
export const INTERVAL_WINDOW_LEAD_MIN = 10;
/** Doors open before a show starts (pre-show window). */
export const DOORS_LEAD_MIN = 30;

export function dayPartOf(startMin: number): DayPart {
  if (startMin < 12 * 60) return "matinee";
  if (startMin < 16 * 60) return "afternoon";
  if (startMin < 20 * 60) return "evening";
  return "night";
}
export const DAY_PARTS: { id: DayPart; label: string }[] = [
  { id: "matinee", label: "Matinee" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
  { id: "night", label: "Night" },
];

export const CHANNELS: { id: "app-seat" | "app-pickup" | "walkup"; label: string; short: string }[] = [
  { id: "app-seat", label: "App · seat delivery", short: "Seat" },
  { id: "app-pickup", label: "App · pickup", short: "Pickup" },
  { id: "walkup", label: "Walk-up", short: "Walk-up" },
];
export function channelLabel(id: string): string {
  return CHANNELS.find((c) => c.id === id)?.label ?? id;
}

export const TIER_IDS: TierId[] = ["blue", "gold", "grandeur", "legacy"];
export const TIER_LABEL: Record<TierId, string> = { blue: "Blue", gold: "Gold", grandeur: "Grandeur", legacy: "Legacy" };

export const PAYMENT_LABEL: Record<string, string> = { upi: "UPI", card: "Card", wallet: "Wallet", counter: "Pay at counter" };

export const RUNNERS = [
  { id: "ravi", name: "Ravi" },
  { id: "sana", name: "Sana" },
  { id: "kiran", name: "Kiran" },
];

export const CATEGORY_LABEL: Record<ProductCategory, string> = {
  combos: "Combos",
  popcorn: "Popcorn",
  snacks: "Nachos & Snacks",
  beverages: "Beverages",
  desserts: "Desserts",
};
export const CATEGORY_IDS: ProductCategory[] = ["combos", "popcorn", "snacks", "beverages", "desserts"];

/* ---------- Products: the base catalog and option bitmasks ---------- */

export const BASE_PRODUCTS: Product[] = PRODUCTS;
export const PRODUCT_INDEX = new Map(BASE_PRODUCTS.map((p, i) => [p.id, i]));

export interface OptionBit {
  /** "groupId:optionId" */
  key: string;
  groupId: string;
  optionId: string;
  bit: number;
}

/** Flattened option list per product, in group order. */
export function optionBitsFor(product: Product): OptionBit[] {
  const out: OptionBit[] = [];
  for (const g of product.optionGroups) for (const o of g.options) out.push({ key: `${g.id}:${o.id}`, groupId: g.id, optionId: o.id, bit: out.length });
  return out;
}

export function maskFor(product: Product, selections: Selections): number {
  let mask = 0;
  for (const b of optionBitsFor(product)) if ((selections[b.groupId] ?? []).includes(b.optionId)) mask |= 1 << b.bit;
  return mask;
}

export function selectionsFromMask(product: Product, mask: number): Selections {
  const sel: Selections = {};
  for (const b of optionBitsFor(product)) {
    if (mask & (1 << b.bit)) (sel[b.groupId] ??= []).push(b.optionId);
  }
  return sel;
}

/** Option keys ("group:option") chosen in a mask. */
export function optionKeysFromMask(product: Product, mask: number): string[] {
  return optionBitsFor(product)
    .filter((b) => mask & (1 << b.bit))
    .map((b) => b.key);
}

/** True when the mask picks a larger-than-default size. */
export function isUpsized(product: Product, mask: number): boolean | null {
  const g = product.optionGroups.find((x) => x.id === "size");
  if (!g) return null;
  const bits = optionBitsFor(product);
  const large = bits.find((b) => b.groupId === "size" && b.optionId === "large");
  return large ? (mask & (1 << large.bit)) !== 0 : false;
}

export function serves(product: Product): number {
  return product.serves ?? 1;
}

/* ---------- Roster (CFG): staff per hour block ---------- */

/** Weekday 0 = Sunday. Hours 10..25 (24, 25 = after midnight). */
export function defaultRoster(): RosterBlock[] {
  const out: RosterBlock[] = [];
  for (let wd = 0; wd < 7; wd++) {
    const weekend = wd === 0 || wd === 6;
    const friday = wd === 5;
    for (let h = 10; h < 26; h++) {
      let counterStaff: number;
      let runners: number;
      if (h < 12) {
        counterStaff = weekend ? 3 : 2;
        runners = 1;
      } else if (h < 17) {
        counterStaff = weekend ? 4 : 3;
        runners = weekend ? 2 : 1;
      } else if (h < 23) {
        counterStaff = weekend ? 5 : friday ? 5 : 4;
        runners = weekend || friday ? 3 : 2;
      } else {
        counterStaff = weekend || friday ? 3 : 2;
        runners = 1;
      }
      out.push({ weekday: wd, hour: h, counterStaff, runners });
    }
  }
  return out;
}

export function rosterAt(roster: RosterBlock[], weekday: number, hour: number): RosterBlock {
  const h = Math.min(25, Math.max(10, hour));
  return roster[weekday * 16 + (h - 10)];
}

/* ---------- Discounts (seeded from the guest app's PROMOS) ---------- */

export function seedDiscounts(today: number): DiscountDef[] {
  const byCode = new Map(PROMOS.map((p) => [p.code, p]));
  const diwaliStart = today - 45;
  return [
    {
      ...byCode.get("ALLU10")!,
      status: "active",
      startDay: 0,
      endDay: null,
      scope: { kind: "all" },
      audience: { kind: "everyone" },
      channel: "app",
      dayParts: null,
      intervalOnly: false,
      createdInAdmin: false,
    },
    {
      ...byCode.get("INTERVAL50")!,
      status: "active",
      startDay: 18,
      endDay: null,
      scope: { kind: "all" },
      audience: { kind: "everyone" },
      channel: "app",
      dayParts: null,
      intervalOnly: true,
      createdInAdmin: false,
    },
    {
      ...byCode.get("FIRSTSHOW")!,
      status: "active",
      startDay: 30,
      endDay: null,
      scope: { kind: "all" },
      audience: { kind: "first-order" },
      channel: "app",
      dayParts: null,
      intervalOnly: false,
      createdInAdmin: false,
    },
    {
      ...byCode.get("DIWALI25")!,
      status: "ended",
      startDay: diwaliStart,
      endDay: diwaliStart + 7,
      scope: { kind: "all" },
      audience: { kind: "everyone" },
      channel: "app",
      dayParts: null,
      intervalOnly: false,
      createdInAdmin: false,
    },
  ];
}

/** Uptake per eligible app order (history and the live slice). */
export const PROMO_UPTAKE: Record<string, number> = {
  ALLU10: 0.055,
  INTERVAL50: 0.1,
  FIRSTSHOW: 0.32,
  DIWALI25: 0.34,
};

/** Uptake for a code created in the admin: the most similar existing code's. */
export function uptakeFor(d: Pick<DiscountDef, "code" | "kind" | "value" | "minSpend" | "intervalOnly" | "audience">): number {
  if (PROMO_UPTAKE[d.code] != null) return PROMO_UPTAKE[d.code];
  if (d.audience.kind === "first-order") return PROMO_UPTAKE.FIRSTSHOW;
  if (d.intervalOnly) return PROMO_UPTAKE.INTERVAL50;
  if (d.kind === "percent") return d.value >= 0.2 ? PROMO_UPTAKE.DIWALI25 * 0.6 : PROMO_UPTAKE.ALLU10;
  return d.minSpend && d.minSpend >= 450 ? PROMO_UPTAKE.INTERVAL50 * 0.7 : PROMO_UPTAKE.INTERVAL50;
}

export function screenName(id: number): string {
  return SCREENS.find((s) => s.id === id)?.name ?? `Screen ${id}`;
}

export function productIndexOf(id: string): number {
  return PRODUCT_INDEX.get(id) ?? -1;
}
