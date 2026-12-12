/* Deterministic dataset generator (plan §6.3). Same seed + same "today" date → the same dataset.
   Per day: shows → admits → order intents → walk-up queue simulation → counter/kitchen simulation
   (accept, prep, hand-over, runners) → quality (issues, ratings) → app sessions → CV (cv.ts).
   Relationships (queue vs pre-orders, waits vs ratings, dwell vs spend, collisions vs service level)
   are emergent from these simulations rather than painted on. */
import { REWARDS, pointsForOrder } from "@/data/rewards";
import { PROMOS, SEAT_DELIVERY_FEE, TAX_RATE } from "@/data/session";
import type { Product, ProductCategory } from "@/types";
import { buildCalendar, atMin, MIN_MS, TODAY_IDX, WINDOW_DAYS } from "./calendar";
import {
  BASE_PRODUCTS,
  DOORS_LEAD_MIN,
  EARLIER_RUNTIME_MIN,
  INTERVAL_LEN_MIN,
  INTERVAL_WINDOW_LEAD_MIN,
  PRODUCT_INDEX,
  PROMO_UPTAKE,
  RELEASE_LEAD_MIN,
  RUNNERS,
  SCREENS,
  dayPartOf,
  defaultRoster,
  filmDefs,
  intervalOffsetFor,
  optionBitsFor,
  rosterAt,
  serves,
  showtimesFor,
} from "./entities";
import { clamp, makeRng, mulberry32, hashString, streamFor, type Rng } from "./rng";
import type {
  Annotation,
  AppSessionFact,
  ChannelId,
  DayPart,
  FilmClass,
  GuestDef,
  IssueKind,
  LineFact,
  OrderFact,
  OrderWindow,
  PauseFact,
  PaymentId,
  ShowFact,
  StockoutFact,
  TierId,
} from "./types";
import { genCvDay, finishCv, type CvAccum, type WalkupParty } from "./cv";

/* ---------- Tunables ---------- */

const WEEKDAY_FACTOR = [1.45, 0.85, 0.8, 0.9, 0.95, 1.25, 1.55]; // Sun..Sat
const DAYPART_FACTOR: Record<DayPart, number> = { matinee: 0.72, afternoon: 0.88, evening: 1.15, night: 0.95 };
const FAMILY_DAYPART: Record<DayPart, number> = { matinee: 1.3, afternoon: 1.12, evening: 0.95, night: 0.6 };
const PARTY: Record<FilmClass, number[]> = {
  family: [0.22, 0.4, 0.23, 0.15],
  blockbuster: [0.34, 0.45, 0.13, 0.08],
  earlier: [0.4, 0.42, 0.12, 0.06],
};
const BASE_WEIGHT: Record<string, number> = {
  "classic-popcorn-combo": 14,
  "interval-combo-for-2": 5,
  "cheese-popcorn-combo": 6,
  "nachos-combo": 7,
  "salted-popcorn": 9,
  "caramel-popcorn": 9,
  "peri-peri-popcorn": 5,
  "loaded-cheese-fries": 7,
  "veg-puff": 4,
  "chicken-puff": 4,
  "chicken-nuggets": 5,
  "chicken-hot-dog": 3,
  coke: 9,
  "cold-coffee": 4,
  "fresh-lime-soda": 3,
  "bottled-water": 3,
  "brownie-sundae": 3.5,
  "kulfi-stick": 3,
};
const CLASS_CAT: Record<FilmClass, Record<ProductCategory, number>> = {
  family: { combos: 1.15, popcorn: 1.05, snacks: 0.8, beverages: 0.85, desserts: 1.7 },
  blockbuster: { combos: 1, popcorn: 0.95, snacks: 1.15, beverages: 1.3, desserts: 0.8 },
  earlier: { combos: 1, popcorn: 1, snacks: 1, beverages: 1, desserts: 1 },
};
const DAYPART_CAT: Record<DayPart, Partial<Record<ProductCategory, number>>> = {
  matinee: { desserts: 1.2, snacks: 0.85 },
  afternoon: {},
  evening: { combos: 1.05 },
  night: { snacks: 1.25, desserts: 0.7 },
};
/** Probabilities of a non-default choice per option key (single-select groups pick one). */
const OPTION_P: Record<string, Record<string, number>> = {
  "classic-popcorn-combo": { "size:large": 0.3, "flavour:caramel": 0.25, "flavour:cheese": 0.17, "flavour:butter": 0.12, "drink:coke-zero": 0.2, "drink:water": 0.07, "extras:extra-cheese": 0.08, "extras:upsize-drink": 0.1 },
  "interval-combo-for-2": { "drinks:coke-zero-mix": 0.25, "drinks:2-coke-zero": 0.1 },
  "cheese-popcorn-combo": { "drink:coke-zero": 0.2, "drink:water": 0.08 },
  "nachos-combo": { "drink:coke-zero": 0.2, "drink:water": 0.08, "dip:cheese-dip": 0.18, "dip:salsa": 0.14 },
  "salted-popcorn": { "size:large": 0.32 },
  "caramel-popcorn": { "size:large": 0.3 },
  "peri-peri-popcorn": { "size:large": 0.26 },
  coke: { "size:large": 0.27, "variant:coke-zero": 0.26 },
  "cold-coffee": { "sweetness:less": 0.3 },
  "fresh-lime-soda": { "style:salted": 0.3, "style:mixed": 0.2 },
};
const MAX_SERVERS = 7;
const MAX_RUNNERS = 3;

const PROMO_BY_CODE = new Map(PROMOS.map((p) => [p.code, p]));

/** Caramel Popcorn was ₹210 until this day (a real price change inside the window). */
const CARAMEL_REPRICE_DAY = 40;

export interface GenResult {
  seed: number;
  todayIso: string;
  days: string[];
  dayStart: number[];
  weekday: number[];
  films: ReturnType<typeof filmDefs>;
  shows: ShowFact[];
  orders: OrderFact[];
  lines: LineFact[];
  sessions: AppSessionFact[];
  guests: GuestDef[];
  cv: ReturnType<typeof finishCv>;
  stockouts: StockoutFact[];
  pauses: PauseFact[];
  roster: ReturnType<typeof defaultRoster>;
  shortStaffedDays: number[];
  annotations: Annotation[];
  /** Day the fryer outage happened (for docs/tests). */
  fryerDay: number;
}

interface Draft {
  o: OrderFact;
  lines: Omit<LineFact, "orderIdx">[];
  units: number;
  slowestPrepMin: number;
  /** Walk-up arrival at the queue (ms), walk-ups only. */
  arrival?: number;
  /** Release onto the board (scheduled pre-orders: 10 min before their interval). */
  rel?: number;
}

/* ---------- Guests ---------- */

function buildGuests(seed: number): { guests: GuestDef[]; cum: Float64Array; propensity: Float64Array } {
  const rng = makeRng(mulberry32(hashString(`${seed}|pool|guests`)));
  const N = 4200;
  const guests: GuestDef[] = [];
  const propensity = new Float64Array(N);
  const cats: ProductCategory[] = ["combos", "popcorn", "snacks", "beverages", "desserts"];
  for (let i = 0; i < N; i++) {
    const r = rng.next();
    const tier: TierId = r < 0.55 ? "blue" : r < 0.8 ? "gold" : r < 0.93 ? "grandeur" : "legacy";
    // 40% existing app users at day 0; the rest join through the window, faster later (adoption).
    const joinDay = i < 1700 ? 0 : Math.min(WINDOW_DAYS - 1, Math.floor(WINDOW_DAYS * Math.sqrt(rng.next())));
    const tierBoost = tier === "legacy" ? 2.2 : tier === "grandeur" ? 1.7 : tier === "gold" ? 1.3 : 1;
    propensity[i] = rng.lognormal(0.9) * tierBoost;
    guests.push({ id: i, tier, joinDay, favourite: cats[rng.weighted([5, 3, 2, 2, 1])] });
  }
  // Sort by join day so "eligible on day d" is a prefix.
  const order = guests.map((_, i) => i).sort((a, b) => guests[a].joinDay - guests[b].joinDay || a - b);
  const sorted = order.map((i, k) => ({ ...guests[i], id: k }));
  const prop = new Float64Array(N);
  order.forEach((i, k) => (prop[k] = propensity[i]));
  const cum = new Float64Array(N);
  let s = 0;
  for (let k = 0; k < N; k++) {
    s += prop[k];
    cum[k] = s;
  }
  return { guests: sorted, cum, propensity: prop };
}

function upperBound(arr: Float64Array, end: number, x: number): number {
  let lo = 0;
  let hi = end;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/* ---------- Product helpers ---------- */

const PRODUCT_BITS = BASE_PRODUCTS.map((p) => optionBitsFor(p));
const BIT_INDEX = PRODUCT_BITS.map((bits) => new Map(bits.map((b) => [b.key, b.bit])));

function priceOf(pIdx: number, mask: number, day: number): number {
  const p = BASE_PRODUCTS[pIdx];
  let price = p.id === "caramel-popcorn" && day < CARAMEL_REPRICE_DAY ? 210 : p.basePrice;
  for (const b of PRODUCT_BITS[pIdx]) {
    if (mask & (1 << b.bit)) {
      const g = p.optionGroups.find((x) => x.id === b.groupId)!;
      price += g.options.find((x) => x.id === b.optionId)!.priceDelta;
    }
  }
  return Math.max(0, price);
}

function chooseMask(rng: Rng, pIdx: number): number {
  const p = BASE_PRODUCTS[pIdx];
  const probs = OPTION_P[p.id] ?? {};
  const bitIdx = BIT_INDEX[pIdx];
  let mask = 0;
  for (const g of p.optionGroups) {
    if (g.type === "single") {
      // Default unless a non-default option wins its roll.
      let chosen = g.options.find((o) => o.default)?.id ?? g.options[0].id;
      const r = rng.next();
      let acc = 0;
      for (const o of g.options) {
        const pr = probs[`${g.id}:${o.id}`];
        if (pr == null || o.default) continue;
        acc += pr;
        if (r < acc) {
          chosen = o.id;
          break;
        }
      }
      mask |= 1 << bitIdx.get(`${g.id}:${chosen}`)!;
    } else if (g.required) {
      // Multi required (Interval combo flavours): defaults 60%, else a random pair.
      const picks = rng.chance(0.6) ? g.options.filter((o) => o.default).map((o) => o.id) : [g.options[rng.int(0, g.options.length - 1)].id, g.options[rng.int(0, g.options.length - 1)].id];
      for (const id of new Set(picks)) mask |= 1 << bitIdx.get(`${g.id}:${id}`)!;
    } else {
      let n = 0;
      for (const o of g.options) {
        const pr = probs[`${g.id}:${o.id}`] ?? 0.06;
        if (n < g.max && rng.chance(pr)) {
          mask |= 1 << bitIdx.get(`${g.id}:${o.id}`)!;
          n++;
        }
      }
    }
  }
  return mask;
}

/* ---------- Main ---------- */

export function generate(seed: number, todayIso: string): GenResult {
  const cal = buildCalendar(todayIso);
  const films = filmDefs(cal.days);
  const roster = defaultRoster();
  const pool = buildGuests(seed);
  const guestLost = new Uint8Array(pool.guests.length);
  const guestOrders = new Int32Array(pool.guests.length);
  const guestLastDay = new Int16Array(pool.guests.length).fill(-1);
  let joinPtr = 0; // first guest not yet joined

  // Incidents.
  const fryerDay = TODAY_IDX - 30;
  let shortStaffed = TODAY_IDX - 13;
  while (cal.weekday[shortStaffed] !== 6) shortStaffed--;
  const shortStaffedDays = [shortStaffed];
  const cvDipDays = [TODAY_IDX - 21, TODAY_IDX - 8];
  const reconDay = TODAY_IDX - 2;
  const cancelledShow = { day: TODAY_IDX - 40, screen: 4, first: true };

  const pIdx = (id: string) => PRODUCT_INDEX.get(id)!;
  const stockouts: StockoutFact[] = [
    // Chicken Hot Dog: unavailable for the last 3 days (matches available:false in the real data).
    { productIdx: pIdx("chicken-hot-dog"), from: atMin(cal, TODAY_IDX - 2, 10 * 60), to: atMin(cal, TODAY_IDX, 26 * 60) },
    { productIdx: pIdx("loaded-cheese-fries"), from: atMin(cal, fryerDay, 17 * 60), to: atMin(cal, fryerDay, 23 * 60) },
    { productIdx: pIdx("chicken-nuggets"), from: atMin(cal, fryerDay, 17 * 60), to: atMin(cal, fryerDay, 23 * 60) },
  ];
  const pauses: PauseFact[] = [];

  const shows: ShowFact[] = [];
  const orders: OrderFact[] = [];
  const lines: LineFact[] = [];
  const sessions: AppSessionFact[] = [];
  const cvAcc: CvAccum = { zones: [], queue: [], funnel: [], flows: [], health: [], zoneDays: new Map() };

  const productCount = BASE_PRODUCTS.length;
  const catOf = BASE_PRODUCTS.map((p) => p.category);
  const pairBev = BASE_PRODUCTS.map((p) => p.pairsWith.map((id) => PRODUCT_INDEX.get(id)).filter((i): i is number => i != null && catOf[i] === "beverages"));
  const beverageIdx = BASE_PRODUCTS.map((p, i) => (p.category === "beverages" ? i : -1)).filter((i) => i >= 0);
  const dessertIdx = BASE_PRODUCTS.map((p, i) => (p.category === "desserts" ? i : -1)).filter((i) => i >= 0);
  const prepMin = BASE_PRODUCTS.map((p) => p.prepMinutes);

  for (let d = 0; d < WINDOW_DAYS; d++) {
    const iso = cal.days[d];
    const wd = cal.weekday[d];
    const p = d / (WINDOW_DAYS - 1); // adoption progress 0..1
    const rS = streamFor(seed, iso, "shows");
    const rO = streamFor(seed, iso, "orders");
    const rQ = streamFor(seed, iso, "queue");
    const rX = streamFor(seed, iso, "ops");
    const rStock = streamFor(seed, iso, "stock");
    const short = shortStaffedDays.includes(d);
    const diwali = d >= TODAY_IDX - 45 && d <= TODAY_IDX - 38;

    // Random short stock-outs (30–100 min) and accepting pauses.
    if (rStock.chance(0.08)) {
      const item = rStock.int(0, productCount - 1);
      const from = atMin(cal, d, rStock.int(13, 21) * 60 + rStock.int(0, 50));
      stockouts.push({ productIdx: item, from, to: from + rStock.int(30, 100) * MIN_MS });
    }
    if (rStock.chance(0.28)) {
      const from = atMin(cal, d, rStock.pick([13 * 60 + 40, 17 * 60 + 25, 18 * 60 + 25, 21 * 60]) + rStock.int(0, 10));
      pauses.push({ day: d, from, to: from + rStock.int(4, 16) * MIN_MS });
    }
    const dayStockouts = stockouts.filter((s) => s.to > cal.dayStart[d] && s.from < atMin(cal, d, 27 * 60));
    const unavailable = (pi: number, t: number) => {
      for (const s of dayStockouts) if (s.productIdx === pi && t >= s.from && t < s.to) return true;
      return false;
    };

    const staffAt = (t: number) => {
      const h = Math.floor((t - cal.dayStart[d]) / 3_600_000);
      const b = rosterAt(roster, wd, h);
      return { counter: Math.max(1, b.counterStaff - (short ? 2 : 0)), runners: Math.max(1, b.runners - (short ? 1 : 0)) };
    };

    /* ----- 1–2. Shows and admits ----- */
    const dayShows: ShowFact[] = [];
    for (const s of SCREENS) {
      const film = films[s.id - 1];
      const open = d >= film.openDay;
      const times = showtimesFor(s.id);
      times.forEach((startMin, k) => {
        const movieId = open ? film.movieId : null;
        const filmClass: FilmClass = open ? film.filmClass : "earlier";
        const runtime = open ? film.runtimeMin : EARLIER_RUNTIME_MIN;
        const dp = dayPartOf(startMin);
        const age = open ? 0.72 + 0.88 * Math.exp(-(d - film.openDay) / 12) : 0.85;
        const base = open ? film.baseOccupancy : 0.36;
        const dpF = DAYPART_FACTOR[dp] * (filmClass === "family" ? FAMILY_DAYPART[dp] : 1);
        const occ = clamp(base * WEEKDAY_FACTOR[wd] * dpF * age * (diwali ? 1.12 : 1) * rS.lognormal(0.13), 0.08, 1);
        const cancelled = d === cancelledShow.day && s.id === cancelledShow.screen && k === 0;
        const admits = cancelled ? 0 : Math.round(s.seats * occ);
        const offset = intervalOffsetFor(runtime);
        const startAt = atMin(cal, d, startMin);
        const dwellBase = filmClass === "blockbuster" ? 14.5 : filmClass === "family" ? 12 : 13;
        const lobbyDwellMin = clamp(dwellBase + (dp === "evening" ? 1.5 : dp === "matinee" ? -1 : 0) + rS.normal(0, 3.6), 4, 30);
        dayShows.push({
          id: `${iso.replace(/-/g, "")}-S${s.id}-${String(Math.floor(startMin / 60)).padStart(2, "0")}${String(startMin % 60).padStart(2, "0")}`,
          day: d,
          screen: s.id,
          movieId,
          filmClass,
          startAt,
          intervalStartAt: startAt + offset * MIN_MS,
          intervalEndAt: startAt + (offset + INTERVAL_LEN_MIN) * MIN_MS,
          endAt: startAt + (runtime + INTERVAL_LEN_MIN) * MIN_MS,
          startMin,
          seats: s.seats,
          admits,
          dayPart: dp,
          source: "box-office",
          lobbyDwellMin: Math.round(lobbyDwellMin * 10) / 10,
          peakOpen: 0,
          peakThroughput5: 0,
          staffAtInterval: 0,
          cancelled,
        });
      });
    }
    dayShows.sort((a, b) => a.startAt - b.startAt || a.screen - b.screen);
    const showBase = shows.length;

    /* ----- 3–7. Order intents per show ----- */
    const drafts: Draft[] = [];
    const walkups: { draft: Draft; showLocal: number }[] = [];
    // New guests who joined today place their first app order today.
    const newToday: number[] = [];
    while (joinPtr < pool.guests.length && pool.guests[joinPtr].joinDay <= d) {
      if (pool.guests[joinPtr].joinDay === d && d > 0) newToday.push(joinPtr);
      joinPtr++;
    }
    let newPtr = 0;
    const pickGuest = (): number => {
      if (newPtr < newToday.length && rO.chance(0.35)) return newToday[newPtr++];
      for (let tries = 0; tries < 4; tries++) {
        const g = Math.min(joinPtr - 1, upperBound(pool.cum, joinPtr, rO.next() * pool.cum[joinPtr - 1]));
        if (guestLost[g] && rO.chance(0.6)) continue;
        if (guestLastDay[g] === d && rO.chance(0.85)) continue; // rarely two visits a day
        return g;
      }
      return Math.min(joinPtr - 1, upperBound(pool.cum, joinPtr, rO.next() * pool.cum[joinPtr - 1]));
    };

    dayShows.forEach((sh, si) => {
      if (sh.cancelled || sh.admits === 0) return;
      const dp = sh.dayPart;
      const cls = sh.filmClass;
      let strike = cls === "family" ? 0.405 : cls === "blockbuster" ? 0.36 : 0.34;
      strike += dp === "evening" ? 0.015 : dp === "night" ? -0.012 : dp === "matinee" && cls === "family" ? 0.02 : 0;
      if (sh.admits / sh.seats > 0.85) strike -= 0.03;
      strike += 0.025 * p;
      // Lobby dwell: class and day-part set the expected stay; a show whose audience lingers longer than
      // expected buys noticeably more (Explore "Do longer lobby stays spend more?" reads r ≈ 0.4).
      const dwellExp = (cls === "blockbuster" ? 14.5 : cls === "family" ? 12 : 13) + (dp === "evening" ? 1.5 : dp === "matinee" ? -1 : 0);
      strike *= (1 + 0.013 * (dwellExp - 13)) * clamp(1 + 0.045 * (sh.lobbyDwellMin - dwellExp), 0.7, 1.35);
      strike = clamp(strike * rO.lognormal(0.08), 0.18, 0.6);
      const targetCovers = sh.admits * strike;
      // Audience app habit varies show to show: an app-heavy crowd pre-orders more and leaves fewer
      // walk-ups for the interval queue (Explore "Does pre-ordering shrink the queue?" reads r ≈ −0.4).
      const appHabit = clamp(rO.normal(0, 1), -1.6, 1.6);
      const appProb = clamp(0.33 + 0.15 * p + (dp === "evening" || dp === "night" ? 0.03 : dp === "matinee" ? -0.03 : 0) + 0.32 * appHabit, 0.08, 0.85);
      const schedProb = clamp(0.28 + 0.32 * p + 0.18 * appHabit, 0.06, 0.85);
      const runtimeMs = sh.endAt - sh.startAt - INTERVAL_LEN_MIN * MIN_MS;
      const catW = CLASS_CAT[cls];
      const dpW = DAYPART_CAT[dp];

      let covers = 0;
      let guard = 0;
      while (covers < targetCovers && guard++ < 400) {
        const isApp = rO.chance(appProb);
        const party = 1 + rO.weighted(PARTY[cls]);
        let window: OrderWindow;
        const wr = rO.next();
        window = wr < 0.32 ? "pre-show" : wr < 0.88 ? "interval" : "other";
        if (window === "other" && !isApp) window = "interval";

        // Timing.
        let t: number;
        let scheduled = false;
        if (window === "pre-show") t = sh.startAt - clamp(rO.normal(12, 7), 0.5, DOORS_LEAD_MIN - 1) * MIN_MS;
        else if (window === "interval") {
          if (isApp && rO.chance(schedProb)) {
            scheduled = true;
            t = sh.startAt + rO.range(5, Math.max(8, (sh.intervalStartAt - sh.startAt) / MIN_MS - RELEASE_LEAD_MIN - 2)) * MIN_MS;
          } else {
            const off = isApp ? clamp(rO.normal(1, 3.2), -INTERVAL_WINDOW_LEAD_MIN + 0.5, 12) : clamp(-0.6 + -Math.log(1 - rO.next()) * 3, -2, 12);
            t = sh.intervalStartAt + off * MIN_MS;
          }
        } else {
          t = sh.startAt + rO.range(8, runtimeMs / MIN_MS - 10) * MIN_MS;
          if (t > sh.intervalStartAt - INTERVAL_WINDOW_LEAD_MIN * MIN_MS && t < sh.intervalEndAt + 4 * MIN_MS) t = sh.intervalEndAt + rO.range(4, 25) * MIN_MS;
        }
        t = Math.round(t / 1000) * 1000;

        // Guest and channel.
        let guestId: number | null = null;
        let tier: TierId | null = null;
        let channel: ChannelId = "walkup";
        if (isApp) {
          guestId = pickGuest();
          tier = pool.guests[guestId].tier;
          let seatP = 0.3 + (dp === "evening" || dp === "night" ? 0.12 : 0) + (cls === "blockbuster" ? 0.05 : 0) + (tier === "grandeur" || tier === "legacy" ? 0.2 : 0);
          if (window === "pre-show") seatP *= 0.45;
          if (window === "other") seatP = 1;
          channel = rO.chance(clamp(seatP, 0, 1)) ? "app-seat" : "app-pickup";
        }

        // Basket.
        const walk = !isApp;
        const drLines: Omit<LineFact, "orderIdx">[] = [];
        const addLine = (pi: number, qty: number) => {
          if (unavailable(pi, t)) {
            // Substitute within the category (seeded): the heaviest available alternative.
            let best = -1;
            let bw = -1;
            for (let j = 0; j < productCount; j++) {
              if (catOf[j] !== catOf[pi] || j === pi || unavailable(j, t)) continue;
              const w = BASE_WEIGHT[BASE_PRODUCTS[j].id] * (0.5 + rO.next());
              if (w > bw) {
                bw = w;
                best = j;
              }
            }
            if (best < 0) return;
            pi = best;
          }
          const mask = chooseMask(rO, pi);
          const existing = drLines.find((l) => l.productIdx === pi && l.optionMask === mask);
          if (existing) existing.quantity += qty;
          else drLines.push({ productIdx: pi, quantity: qty, optionMask: mask, unitPricePaid: priceOf(pi, mask, d) });
        };
        const weights = new Float64Array(productCount);
        for (let j = 0; j < productCount; j++) {
          const pr = BASE_PRODUCTS[j];
          let w = BASE_WEIGHT[pr.id] ?? 2;
          w *= catW[pr.category] * (dpW[pr.category] ?? 1);
          if (pr.category === "beverages") w *= 0.45;
          if (walk && pr.category === "combos") w *= 0.8;
          if (walk && pr.category === "popcorn") w *= 1.25;
          if (pr.id === "interval-combo-for-2") w *= party >= 2 ? (cls === "family" ? 1.25 : 1.05) : 0.12;
          if (guestId != null && pool.guests[guestId].favourite === pr.category) w *= 1.5;
          weights[j] = w;
        }
        const mains = party === 1 ? 1 : party === 2 ? (rO.chance(0.72) ? 1 : 2) : party === 3 ? (rO.chance(0.6) ? 2 : 3) : rO.chance(0.5) ? 2 : 3;
        for (let k = 0; k < mains; k++) {
          const pi = rO.weighted(weights);
          const qty = party >= 2 && (catOf[pi] === "popcorn" || catOf[pi] === "beverages") && rO.chance(0.25) ? 2 : 1;
          addLine(pi, qty);
        }
        const hasBev = drLines.some((l) => catOf[l.productIdx] === "beverages");
        const hasCombo = drLines.some((l) => catOf[l.productIdx] === "combos");
        if (!hasBev && !hasCombo && rO.chance(walk ? 0.4 : 0.52)) {
          const first = drLines[0];
          const opts = first ? pairBev[first.productIdx] : [];
          const bi = opts.length && rO.chance(0.6) ? rO.pick(opts) : beverageIdx[rO.weighted(beverageIdx.map((i) => BASE_WEIGHT[BASE_PRODUCTS[i].id]))];
          addLine(bi, party >= 2 && rO.chance(0.4) ? 2 : 1);
        }
        if (rO.chance(cls === "family" ? 0.17 : 0.08)) addLine(dessertIdx[rO.weighted([3.5, 3])], 1);
        if (drLines.length === 0) addLine(pIdx("coke"), 1);

        let units = 0;
        let food = 0;
        let slowest = 1;
        for (const l of drLines) {
          units += l.quantity;
          if (catOf[l.productIdx] !== "beverages") food += serves(BASE_PRODUCTS[l.productIdx]) * l.quantity;
          slowest = Math.max(slowest, prepMin[l.productIdx]);
        }
        const orderCovers = Math.max(1, Math.min(party, food || 1));
        covers += orderCovers;

        const payR = rO.next();
        const payment: PaymentId = isApp
          ? channel === "app-pickup" && payR < 0.13
            ? "counter"
            : payR < 0.66
              ? "upi"
              : payR < 0.9
                ? "card"
                : "wallet"
          : payR < 0.55
            ? "upi"
            : payR < 0.84
              ? "card"
              : "counter";

        const o: OrderFact = {
          id: "",
          showIdx: showBase + si,
          day: d,
          placedAt: t,
          window,
          channel,
          payment,
          scheduled,
          guestId,
          tier,
          covers: orderCovers,
          lineStart: 0,
          lineCount: 0,
          promoCode: null,
          voucherRewardId: null,
          gross: 0,
          discount: 0,
          promoDiscount: 0,
          voucherDiscount: 0,
          pointsDiscount: 0,
          net: 0,
          tax: 0,
          fee: 0,
          refund: 0,
          pointsRedeemed: 0,
          pointsEarned: 0,
          prepTargetMs: slowest * MIN_MS,
          nudges: 0,
          qrExpired: false,
          late: false,
          issue: null,
          rating: 0,
          groupOrder: isApp && rO.chance(0.04),
          handoverMismatch: false,
          firstAppOrder: false,
          roll: rO.next(),
        };
        const draft: Draft = { o, lines: drLines, units, slowestPrepMin: slowest, rel: scheduled ? sh.intervalStartAt - RELEASE_LEAD_MIN * MIN_MS : undefined };
        if (isApp) {
          // Promo, voucher and points (app only).
          applyPromos(rO, draft, d, sh, guestId!, guestOrders[guestId!] === 0, guestLastDay[guestId!] !== d, diwali);
          guestOrders[guestId!]++;
          if (guestOrders[guestId!] === 1) o.firstAppOrder = true;
          guestLastDay[guestId!] = d;
          // Pay-at-counter QR expiry and other cancellations.
          if (payment === "counter" && rO.chance(0.085)) {
            o.qrExpired = true;
            o.cancelledAt = t + 5 * MIN_MS;
          } else if (rO.chance(0.008)) o.cancelledAt = t + rO.range(0.5, 3) * MIN_MS;
          drafts.push(draft);
        } else {
          draft.arrival = t;
          walkups.push({ draft, showLocal: si });
        }
      }
    });

    /* ----- Walk-up queue simulation (tills = counter staff − 1) ----- */
    walkups.sort((a, b) => a.draft.arrival! - b.draft.arrival!);
    const tillFree = new Float64Array(MAX_SERVERS);
    const parties: WalkupParty[] = [];
    for (const w of walkups) {
      const dr = w.draft;
      const arrival = dr.arrival!;
      const tills = clamp(staffAt(arrival).counter - 2, 1, MAX_SERVERS);
      let ti = 0;
      for (let k = 1; k < tills; k++) if (tillFree[k] < tillFree[ti]) ti = k;
      const free = Math.max(arrival, tillFree[ti]);
      const wait = free - arrival;
      const patience = 5.8 * MIN_MS * rQ.lognormal(0.55);
      // CV sees the party join the line a little before the till decision: the shuffle to the counter
      // (so an empty queue still reads ~0:20, not 0:00).
      const joinAt = arrival - rQ.range(12, 40) * 1000;
      const showIdx = dr.o.showIdx;
      if (wait > patience) {
        parties.push({ showIdx, joinAt, leaveAt: arrival + patience * rQ.range(0.55, 0.9), reached: false, purchased: false, units: dr.units, people: Math.max(1, dr.o.covers) });
        continue;
      }
      const service = (48 + 16 * dr.units) * 1000 * rQ.lognormal(0.25);
      tillFree[ti] = free + service;
      const purchased = rQ.chance(0.955);
      parties.push({ showIdx, joinAt, leaveAt: free, reached: true, purchased, units: dr.units, people: Math.max(1, dr.o.covers) });
      if (!purchased) continue;
      dr.o.placedAt = Math.round((free + service * 0.7) / 1000) * 1000;
      dr.o.acceptedAt = dr.o.placedAt;
      drafts.push(dr);
    }

    /* ----- Money ----- */
    for (const dr of drafts) priceDraft(dr);

    /* ----- Counter simulation: accept → prep → ready → hand-over / runner ----- */
    drafts.sort((a, b) => releaseOf(a) - releaseOf(b));
    const servers = new Float64Array(MAX_SERVERS);
    const runners = new Float64Array(MAX_RUNNERS);
    const runnerOut = new Float64Array(MAX_RUNNERS);
    const runnerScreen = new Int8Array(MAX_RUNNERS);
    const runnerLoad = new Int8Array(MAX_RUNNERS);
    const openDone: number[] = []; // sorted done times of processed orders
    const pauseList = pauses.filter((x) => x.day === d);
    for (const dr of drafts) {
      const o = dr.o;
      if (o.cancelledAt != null) continue;
      const sh = dayShows[o.showIdx - showBase];
      let release = releaseOf(dr);
      if (o.scheduled) o.releasedAt = release;
      // Paused counter: app orders wait for the switch.
      for (const pz of pauseList) if (o.channel !== "walkup" && release >= pz.from && release < pz.to) release = pz.to;
      const staff = staffAt(release);
      // Open orders right now (counter load).
      let lo = 0;
      let hi = openDone.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (openDone[mid] <= release) lo = mid + 1;
        else hi = mid;
      }
      const open = openDone.length - lo;
      if (o.channel !== "walkup") o.acceptedAt = release + Math.round((12 + 38 * rX.next()) * (1 + open / (5 * staff.counter)) * 1000);
      const accepted = o.acceptedAt!;
      let si = 0;
      const k = clamp(staff.counter, 1, MAX_SERVERS);
      for (let s = 1; s < k; s++) if (servers[s] < servers[si]) si = s;
      const start = Math.max(accepted, servers[si]);
      const busy = (30 + 15 * dr.units) * 1000 * rX.lognormal(0.2);
      servers[si] = start + busy;
      const cook = dr.slowestPrepMin * 60_000 * 0.8 * rX.lognormal(0.22);
      o.readyAt = Math.round(start + Math.max(busy, cook));
      const ready = o.readyAt;
      if (o.channel === "app-seat") {
        const rk = clamp(staff.runners, 1, MAX_RUNNERS);
        const earliest = o.scheduled ? Math.max(ready, sh.intervalStartAt - 1.5 * MIN_MS) : ready + 20_000;
        // Batching: a runner leaving for the same screen within 90 s takes this order too (max 3 a trip).
        let ri = -1;
        for (let s = 0; s < rk; s++) {
          if (runnerScreen[s] === sh.screen && runnerLoad[s] < 3 && Math.abs(runnerOut[s] - earliest) < 90_000 && runnerOut[s] >= ready) ri = s;
        }
        if (ri >= 0) {
          o.outAt = Math.round(runnerOut[ri]);
          runnerLoad[ri]++;
          o.doneAt = Math.round(o.outAt + rX.range(1.8, 3.8) * MIN_MS + 0.4 * MIN_MS * (runnerLoad[ri] - 1));
          runners[ri] = Math.max(runners[ri], o.doneAt + rX.range(0.8, 1.6) * MIN_MS);
        } else {
          ri = 0;
          for (let s = 1; s < rk; s++) if (runners[s] < runners[ri]) ri = s;
          o.outAt = Math.round(Math.max(earliest, runners[ri]));
          o.doneAt = Math.round(o.outAt + rX.range(1.8, 3.8) * MIN_MS + (sh.screen <= 2 ? 0.3 * MIN_MS : 0));
          runners[ri] = o.doneAt + rX.range(0.8, 1.6) * MIN_MS;
          runnerOut[ri] = o.outAt;
          runnerScreen[ri] = sh.screen;
          runnerLoad[ri] = 1;
        }
        o.runnerId = RUNNERS[ri].id;
      } else if (o.channel === "app-pickup") {
        const come = o.scheduled ? Math.max(ready, sh.intervalStartAt + rX.range(0.4, 4) * MIN_MS) : ready + (0.2 - Math.log(1 - rX.next()) * 1.3) * MIN_MS;
        o.doneAt = Math.round(come + (rX.chance(0.028) ? rX.range(8, 15) * MIN_MS : 0.3 * MIN_MS));
        const waited = o.doneAt - ready;
        o.nudges = waited > 6 * MIN_MS ? 2 : waited > 3 * MIN_MS ? 1 : 0;
      } else {
        o.doneAt = Math.round(ready + rX.range(0.15, 0.6) * MIN_MS);
      }
      // Insert done into sorted list.
      const done = o.doneAt!;
      let a = 0;
      let b = openDone.length;
      while (a < b) {
        const mid = (a + b) >> 1;
        if (openDone[mid] < done) a = mid + 1;
        else b = mid;
      }
      openDone.splice(a, 0, done);

      // Late at any stage (the counter's urgency thresholds).
      const waitAccept = accepted - (o.releasedAt ?? o.placedAt);
      const prepRatio = (ready - accepted) / o.prepTargetMs;
      o.late =
        waitAccept > 4 * MIN_MS ||
        prepRatio > 1.5 ||
        (o.channel === "app-seat" && (o.outAt! - ready > 3 * MIN_MS || done - o.outAt! > 7 * MIN_MS)) ||
        (o.channel === "app-pickup" && done - ready > 8 * MIN_MS);

      // Quality.
      // What the guest felt: pre-orders count from the interval start, the rest from placing.
      const feltMin = (o.scheduled ? Math.max(0, done - sh.intervalStartAt) : done - o.placedAt) / MIN_MS;
      const missed = o.window === "interval" && done > sh.intervalEndAt;
      const issueP = 0.01 + (o.late ? 0.035 : 0) + (missed ? 0.03 : 0) + 0.004 * (dr.units - 1);
      if (rX.chance(issueP)) {
        const kinds: IssueKind[] = ["wrong-item", "missing-item", "late", "cold", "other"];
        o.issue = kinds[rX.weighted([0.3, 0.25, o.late || missed ? 0.45 : 0.05, 0.12, 0.05])];
        o.issueResolvedMs = Math.round(rX.range(2.5, 13) * MIN_MS);
        if ((o.issue === "wrong-item" || o.issue === "missing-item") && rX.chance(0.6)) {
          const l = dr.lines[rX.int(0, dr.lines.length - 1)];
          o.refund = Math.min(o.net, l.unitPricePaid);
        }
      }
      if (o.channel !== "walkup" && rX.chance(0.38)) {
        const mean = 5.08 - 0.19 * Math.max(0, feltMin - 4) - (o.issue ? 1.4 : 0) - (missed ? 0.4 : 0);
        o.rating = clamp(Math.round(rX.normal(mean, 0.56)), 1, 5) as OrderFact["rating"];
      }
      o.handoverMismatch = rX.chance(0.005);
      if (o.guestId != null && o.firstAppOrder && (missed || o.late) && rX.chance(0.45)) guestLost[o.guestId] = 1;
    }

    /* ----- Counter load per show: peak open orders and peak 5-min throughput in the interval window ----- */
    const base0 = cal.dayStart[d] + 10 * 60 * MIN_MS;
    const M = 17 * 60;
    const diff = new Int32Array(M + 2);
    const handed = new Int32Array(M + 1);
    for (const dr of drafts) {
      const o = dr.o;
      if (o.cancelledAt != null || o.doneAt == null) continue;
      const a = clamp(Math.floor(((o.releasedAt ?? o.placedAt) - base0) / MIN_MS), 0, M);
      const b = clamp(Math.floor((o.doneAt - base0) / MIN_MS), 0, M);
      diff[a]++;
      diff[b + 1]--;
      handed[b]++;
    }
    const openAt = new Int32Array(M + 1);
    let run = 0;
    for (let m = 0; m <= M; m++) {
      run += diff[m];
      openAt[m] = run;
    }
    for (const sh of dayShows) {
      const a = clamp(Math.floor((sh.intervalStartAt - INTERVAL_WINDOW_LEAD_MIN * MIN_MS - base0) / MIN_MS), 0, M);
      const b = clamp(Math.floor((sh.intervalEndAt - base0) / MIN_MS), 0, M);
      let peak = 0;
      let thr = 0;
      for (let m = a; m <= b; m++) {
        if (openAt[m] > peak) peak = openAt[m];
        let s5 = 0;
        for (let k = 0; k < 5 && m + k <= M; k++) s5 += handed[m + k];
        if (s5 > thr) thr = s5;
      }
      sh.peakOpen = peak;
      sh.peakThroughput5 = thr;
      sh.staffAtInterval = staffAt(sh.intervalStartAt).counter;
    }

    /* ----- Commit the day: orders sorted by placedAt; lines flattened ----- */
    drafts.sort((a, b) => a.o.placedAt - b.o.placedAt);
    for (const dr of drafts) {
      const idx = orders.length;
      const o = dr.o;
      o.id = `CF${String(10001 + idx)}`;
      o.lineStart = lines.length;
      o.lineCount = dr.lines.length;
      for (const l of dr.lines) lines.push({ ...l, orderIdx: idx });
      o.pointsEarned = o.cancelledAt != null || o.guestId == null ? 0 : pointsForOrder(o.net + o.tax + o.fee);
      orders.push(o);
    }
    shows.push(...dayShows);

    /* ----- App sessions per show (funnel) ----- */
    const paidByShow = new Map<number, { paid: number; cancelled: number }>();
    for (const dr of drafts) {
      if (dr.o.channel === "walkup") continue;
      const e = paidByShow.get(dr.o.showIdx) ?? { paid: 0, cancelled: 0 };
      if (dr.o.cancelledAt != null) e.cancelled++;
      else e.paid++;
      paidByShow.set(dr.o.showIdx, e);
    }
    dayShows.forEach((sh, si) => {
      const e = paidByShow.get(showBase + si) ?? { paid: 0, cancelled: 0 };
      const reachedPayment = Math.round(e.paid / rO.range(0.86, 0.92)) + e.cancelled;
      const addedToCart = Math.round(reachedPayment / rO.range(0.64, 0.74));
      const viewedMenu = Math.round(addedToCart / rO.range(0.52, 0.62));
      const opened = Math.min(sh.admits, Math.round(viewedMenu / rO.range(0.84, 0.9)));
      sessions.push({ showIdx: showBase + si, opened: Math.max(opened, viewedMenu), viewedMenu, addedToCart, reachedPayment, paid: e.paid });
    });

    /* ----- CV (simulated preview) ----- */
    genCvDay({
      seed,
      cal,
      day: d,
      shows: dayShows,
      showBase,
      drafts: drafts.map((x) => x.o),
      parties,
      cvDip: cvDipDays.includes(d),
      reconLow: d === reconDay,
      fine: d >= TODAY_IDX - 7,
      acc: cvAcc,
    });
  }

  /* ----- Annotations ----- */
  const annotations: Annotation[] = [];
  for (const f of films) if (f.openDay > 0) annotations.push({ day: f.openDay, kind: "opening", label: `${f.title} opens` });
  annotations.push({ day: 18, kind: "promo-start", label: "INTERVAL50 launched" });
  annotations.push({ day: 30, kind: "promo-start", label: "FIRSTSHOW launched" });
  annotations.push({ day: TODAY_IDX - 45, kind: "promo-start", label: "DIWALI25 starts" });
  annotations.push({ day: TODAY_IDX - 38, kind: "promo-end", label: "DIWALI25 ends" });
  annotations.push({ day: fryerDay, kind: "incident", label: "Fryer outage, evening" });
  for (const s of shortStaffedDays) annotations.push({ day: s, kind: "incident", label: "Short-staffed Saturday" });
  annotations.sort((a, b) => a.day - b.day);

  return {
    seed,
    todayIso,
    days: cal.days,
    dayStart: cal.dayStart,
    weekday: cal.weekday,
    films,
    shows,
    orders,
    lines,
    sessions,
    guests: pool.guests,
    cv: finishCv(cvAcc, cal),
    stockouts,
    pauses,
    roster,
    shortStaffedDays,
    annotations,
    fryerDay,
  };

  /* ----- helpers bound to this run ----- */

  function releaseOf(dr: Draft): number {
    const o = dr.o;
    if (dr.rel != null) return dr.rel;
    if (o.payment === "counter" && o.channel !== "walkup") return o.placedAt + 2 * MIN_MS;
    return o.placedAt;
  }

  function applyPromos(rng: Rng, dr: Draft, day: number, sh: ShowFact, guest: number, firstEver: boolean, firstToday: boolean, diwali: boolean) {
    const o = dr.o;
    void sh;
    const gross = () => dr.lines.reduce((s, l) => s + l.unitPricePaid * l.quantity, 0);
    const stretch = (min: number) => {
      // Redeeming baskets stretch toward the minimum spend.
      const g = gross();
      if (g < min && g >= min - 140 && rng.chance(0.55)) {
        const add = g < min - 80 ? pIdx("salted-popcorn") : pIdx("coke");
        const mask = chooseMask(rng, add);
        dr.lines.push({ productIdx: add, quantity: 1, optionMask: mask, unitPricePaid: priceOf(add, mask, day) });
        dr.units += 1;
      }
    };
    let code: string | null = null;
    if (diwali && rng.chance(PROMO_UPTAKE.DIWALI25)) code = "DIWALI25";
    else if (day >= 30 && (firstEver || firstToday) && rng.chance(firstEver ? PROMO_UPTAKE.FIRSTSHOW : 0.012)) {
      stretch(499);
      if (gross() >= 499) code = "FIRSTSHOW";
    } else if (day >= 18 && o.scheduled && rng.chance(PROMO_UPTAKE.INTERVAL50 * 1.6)) {
      stretch(349);
      if (gross() >= 349) code = "INTERVAL50";
    } else if (rng.chance(PROMO_UPTAKE.ALLU10)) code = "ALLU10";
    o.promoCode = code;
    // Vouchers (rewards) for Gold and above, and points.
    const tier = o.tier;
    if (tier && tier !== "blue" && rng.chance(0.03)) {
      const r = REWARDS[rng.weighted([5, 2, 2, 1, 0])];
      if (r.benefit.kind === "free-item") {
        const bi = pIdx(r.benefit.productId);
        dr.lines.push({ productIdx: bi, quantity: 1, optionMask: 0, unitPricePaid: priceOf(bi, 0, day) });
        dr.units += 1;
      }
      o.voucherRewardId = r.id;
    }
    if (rng.chance(0.045)) o.pointsRedeemed = 100 * rng.int(1, 4);
    void guest;
  }

  function priceDraft(dr: Draft) {
    const o = dr.o;
    let gross = 0;
    for (const l of dr.lines) gross += l.unitPricePaid * l.quantity;
    let promo = 0;
    if (o.promoCode) {
      const def = PROMO_BY_CODE.get(o.promoCode)!;
      promo = def.kind === "percent" ? Math.min(def.max ?? Infinity, Math.round(gross * def.value)) : def.value;
    }
    let voucher = 0;
    if (o.voucherRewardId) {
      const r = REWARDS.find((x) => x.id === o.voucherRewardId)!;
      const b = r.benefit;
      if (b.kind === "free-item") voucher = priceOf(pIdx(b.productId), 0, o.day);
      else if (b.kind === "flat") {
        const eligible = b.category ? dr.lines.filter((l) => catOf[l.productIdx] === b.category).reduce((s, l) => s + l.unitPricePaid * l.quantity, 0) : gross;
        voucher = eligible >= (b.minSpend ?? 0) ? Math.min(b.amount, eligible) : 0;
        if (!voucher) o.voucherRewardId = null;
      }
    }
    const after = Math.max(0, gross - promo - voucher);
    const points = Math.min(after, o.pointsRedeemed * 0.25);
    if (points < o.pointsRedeemed * 0.25) o.pointsRedeemed = Math.floor(points / 25) * 100;
    const pointsD = o.pointsRedeemed * 0.25;
    o.gross = gross;
    o.promoDiscount = promo;
    o.voucherDiscount = voucher;
    o.pointsDiscount = pointsD;
    o.discount = promo + voucher + pointsD;
    o.net = gross - o.discount;
    o.tax = Math.round(o.net * TAX_RATE * 100) / 100;
    o.fee = o.channel === "app-seat" && o.tier !== "grandeur" && o.tier !== "legacy" ? SEAT_DELIVERY_FEE : 0;
  }
}

/** Day part of a show, re-exported for metrics. */
export type { DayPart };
export type { Product };
