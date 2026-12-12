/* Admin back office: dataset and editable-entity types (plan §6.2).
   Everything here is plain data so the dataset can be built once and shared. */
import type { OptionGroup, Product, ProductCategory } from "@/types";
import type { PromoDef } from "@/data/session";

export type ChannelId = "app-seat" | "app-pickup" | "walkup";
export type SourceId = "APP" | "CTR" | "CV" | "BO" | "RCP" | "CFG";
export type TierId = "blue" | "gold" | "grandeur" | "legacy";
export type DayPart = "matinee" | "afternoon" | "evening" | "night";
export type OrderWindow = "pre-show" | "interval" | "other";
export type PaymentId = "upi" | "card" | "wallet" | "counter";
export type IssueKind = "wrong-item" | "missing-item" | "late" | "cold" | "other";
export type FilmClass = "blockbuster" | "family" | "earlier";
export type ZoneId =
  | "entrance"
  | "ticket_check"
  | "lobby"
  | "concession_queue"
  | "counter_pickup"
  | "lounge"
  | "washrooms"
  | "corridor_a"
  | "corridor_b";

export type ScreenNo = 1 | 2 | 3 | 4;

export interface ScreenDef {
  id: ScreenNo;
  name: string;
  seats: number;
  /** The film this screen runs in the dataset (1:1). */
  movieId: string;
}

export interface FilmDef {
  movieId: string;
  title: string;
  screen: ScreenNo;
  filmClass: FilmClass;
  runtimeMin: number;
  /** ISO date the film opened at the venue (inside the 91-day window). */
  openDate: string;
  baseOccupancy: number;
}

export interface ShowFact {
  /** "20261211-S1-1930" */
  id: string;
  /** Day index: 0 = oldest, 90 = today. */
  day: number;
  screen: ScreenNo;
  /** null = "Earlier titles" (before this screen's film opened). */
  movieId: string | null;
  filmClass: FilmClass;
  startAt: number;
  intervalStartAt: number;
  intervalEndAt: number;
  endAt: number;
  /** Minutes from midnight of the show day (may exceed 1440 for after-midnight intervals). */
  startMin: number;
  seats: number;
  admits: number;
  dayPart: DayPart;
  source: "box-office" | "override";
  /** Pre-show lobby dwell of this show's audience, minutes (CV). */
  lobbyDwellMin: number;
  /** Peak simultaneous open orders during this show's interval window (CTR). */
  peakOpen: number;
  /** Max orders handed over in any 5-min window inside the interval window (CTR). */
  peakThroughput5: number;
  /** Rostered counter staff at interval start. */
  staffAtInterval: number;
  cancelled: boolean;
}

export interface OrderFact {
  /** "CF48213" */
  id: string;
  /** Index of the show in Dataset.shows. */
  showIdx: number;
  day: number;
  placedAt: number;
  window: OrderWindow;
  channel: ChannelId;
  payment: PaymentId;
  /** Interval pre-order (placed before the interval, scheduled for it). */
  scheduled: boolean;
  guestId: number | null;
  tier: TierId | null;
  /** Heads this order feeds (strike rate numerator). */
  covers: number;
  /** Index range into the flat LineFact array. */
  lineStart: number;
  lineCount: number;
  promoCode: string | null;
  /** Reward id when a loyalty voucher was used. */
  voucherRewardId: string | null;
  /** Money as actually paid (history) or as generated intent (today; repriced on read, see live.ts). */
  gross: number;
  discount: number;
  promoDiscount: number;
  voucherDiscount: number;
  pointsDiscount: number;
  net: number;
  tax: number;
  fee: number;
  refund: number;
  pointsRedeemed: number;
  pointsEarned: number;
  /** Counter stage timestamps (undefined when not reached). */
  releasedAt?: number;
  acceptedAt?: number;
  readyAt?: number;
  outAt?: number;
  doneAt?: number;
  cancelledAt?: number;
  prepTargetMs: number;
  runnerId?: string;
  nudges: number;
  qrExpired: boolean;
  /** Hit the counter's "late" urgency at any stage. */
  late: boolean;
  issue: IssueKind | null;
  issueResolvedMs?: number;
  /** 0 = not rated. */
  rating: 0 | 1 | 2 | 3 | 4 | 5;
  groupOrder: boolean;
  /** Hand-over dialog caught a scan or keypad mismatch. */
  handoverMismatch: boolean;
  /** Guest's first app order ever. */
  firstAppOrder: boolean;
  /** Seeded uniform roll in [0,1): drives live-slice promo uptake for codes created today. */
  roll: number;
}

export interface LineFact {
  orderIdx: number;
  productIdx: number;
  quantity: number;
  /** Bitmask over the product's flattened option list (see entities.optionBits). */
  optionMask: number;
  /** List price per unit at order time (incl. option deltas). */
  unitPricePaid: number;
}

export interface AppSessionFact {
  showIdx: number;
  opened: number;
  viewedMenu: number;
  addedToCart: number;
  reachedPayment: number;
  paid: number;
}

/** 15-min grain for history, 5-min for the last 7 days and today. `t` = bucket start, minutes from midnight. */
export interface CvBucket {
  day: number;
  t: number;
  len: number;
  zone: ZoneId;
  occupancyMean: number;
  occupancyPeak: number;
  dwellMedianSec: number;
  entries: number;
}
export interface CvQueueBucket {
  day: number;
  t: number;
  len: number;
  lenMean: number;
  lenPeak: number;
  waitMedianSec: number;
  waitP90Sec: number;
  joined: number;
  abandoned: number;
  reachedCounter: number;
}
export interface CvConcessionFunnel {
  showIdx: number;
  day: number;
  passed: number;
  approached: number;
  joined: number;
  reachedCounter: number;
  abandoned: number;
  purchased: number;
}
export interface CvFlow {
  day: number;
  from: ZoneId;
  to: ZoneId | "screen" | "exit";
  count: number;
}
/** 40 × 24 grid of person-seconds; frames for today and a "typical day" composite only. */
export interface CvHeatFrame {
  kind: "today" | "typical";
  t: number;
  cells: Uint16Array;
}
export interface CvHealth {
  day: number;
  coverage: number;
  entries: number;
  admits: number;
}

export interface StockoutFact {
  productIdx: number;
  from: number;
  to: number;
}
export interface PauseFact {
  day: number;
  from: number;
  to: number;
}
export interface RosterBlock {
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  hour: number;
  counterStaff: number;
  runners: number;
}

export interface GuestDef {
  id: number;
  tier: TierId;
  joinDay: number;
  favourite: ProductCategory;
}

export interface Annotation {
  day: number;
  kind: "opening" | "promo-start" | "promo-end" | "incident";
  label: string;
}

export interface DatasetIndex {
  /** orders of day d are [ordersByDayStart[d], ordersByDayStart[d+1]) (orders are sorted by day, then placedAt). */
  ordersByDayStart: Int32Array;
  /** shows of day d are [showsByDayStart[d], showsByDayStart[d+1]). */
  showsByDayStart: Int32Array;
  /** order indices per show. */
  ordersByShow: Int32Array[];
  /** line indices per product (base catalog only). */
  linesByProduct: Int32Array[];
  /** show id → index */
  showIdx: Map<string, number>;
  /** First order day per guest (-1 = none). */
  guestFirstDay: Int16Array;
  /** Sorted order days per guest (app orders, non-cancelled). */
  guestOrderDays: Map<number, number[]>;
  /** CV queue bucket indices per day. */
  queueByDayStart: Int32Array;
  /** CV zone bucket indices per day. */
  zonesByDayStart: Int32Array;
}

export interface Dataset {
  /** `${seed}:${todayIso}` */
  id: string;
  seed: number;
  /** Day index of today (always 90). */
  today: number;
  /** ISO dates (local), length 91. */
  days: string[];
  /** Local midnight ms per day. */
  dayStart: number[];
  /** 0 = Sunday … 6 = Saturday per day. */
  weekday: number[];
  screens: ScreenDef[];
  films: FilmDef[];
  shows: ShowFact[];
  orders: OrderFact[];
  lines: LineFact[];
  sessions: AppSessionFact[];
  guests: GuestDef[];
  cv: {
    zones: CvBucket[];
    queue: CvQueueBucket[];
    funnel: CvConcessionFunnel[];
    flows: CvFlow[];
    heat: CvHeatFrame[];
    health: CvHealth[];
  };
  stockouts: StockoutFact[];
  pauses: PauseFact[];
  roster: RosterBlock[];
  /** Days with a short-staffed roster (counter −2, runners −1). */
  shortStaffedDays: number[];
  annotations: Annotation[];
  index: DatasetIndex;
  /** Build time, ms. */
  buildMs: number;
}

/* ---------- Editable entities (the admin store) ---------- */

export interface Ingredient {
  id: string;
  name: string;
  unit: "g" | "ml" | "each";
  /** ₹ per unit */
  unitCost: number;
  supplier: string;
}

export interface RecipeLine {
  ingredientId: string;
  /** May be negative in option deltas (e.g. swapping a regular tub for a large one). */
  qty: number;
}

export interface Recipe {
  productId: string;
  base: RecipeLine[];
  /** Combos: component products costed at their own recipe (default configuration unless optionHint). */
  components?: { productId: string; optionHint?: string }[];
  /** Keyed by "groupId:optionId": delta lines added when that option is chosen. */
  optionCosts: Record<string, RecipeLine[]>;
  wastagePct: number;
}

export interface CatalogItem {
  product: Product;
  price: number;
  available: boolean;
  /** App-time ms the item is back, when unavailable. */
  soldOutUntil?: number;
  prepMinutes: number;
  /** Keyed by "groupId:optionId" → price delta. */
  optionDeltas: Record<string, number>;
  /** Created in the admin (no history). */
  createdInAdmin: boolean;
  /** App-time ms the item was created (admin-created only). */
  createdAt?: number;
  archived: boolean;
  /** Local object URL for an uploaded photo (admin-created). */
  photoUrl?: string;
}

export type DiscountStatus = "active" | "paused" | "ended" | "scheduled";

export interface DiscountDef extends PromoDef {
  status: DiscountStatus;
  startDay: number;
  endDay: number | null;
  scope: { kind: "all" } | { kind: "category"; category: ProductCategory } | { kind: "items"; productIds: string[] };
  audience: { kind: "everyone" } | { kind: "tier"; min: TierId } | { kind: "first-order" };
  channel: "app";
  dayParts: DayPart[] | null;
  intervalOnly: boolean;
  createdInAdmin: boolean;
  /** App-time ms the code was created in the admin (live-slice eligibility starts here). */
  createdAt?: number;
}

export interface ShowOverride {
  /** Interval start, minutes after show start. */
  intervalOffsetMin?: number;
  /** Interval length, minutes (10, 15 or 20). */
  intervalLenMin?: number;
  /** Show start shift in minutes (from an accepted box-office change). */
  startShiftMin?: number;
  source: "override" | "box-office";
}

export interface NewProductInput {
  name: string;
  category: ProductCategory;
  price: number;
  veg: boolean;
  description: string;
  caption?: string;
  tags?: Product["tags"];
  prepMinutes: number;
  optionGroups?: OptionGroup[];
  photoUrl?: string;
  recipe?: Omit<Recipe, "productId">;
}
