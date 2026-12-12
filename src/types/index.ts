/* ==========================================================================
   CineFlow domain types. Shared by data, store, components and screens.
   ========================================================================== */

/* ---------- Products ---------- */

export type ProductCategory = "combos" | "popcorn" | "snacks" | "beverages" | "desserts";

export type ProductTag = "Bestseller" | "New" | "Quick";

/** Keys of the lucide icons used for the designed image fallback. */
export type ProductIconKey =
  | "popcorn"
  | "cup"
  | "coffee"
  | "water"
  | "citrus"
  | "cookie"
  | "ice-cream"
  | "sandwich"
  | "drumstick"
  | "croissant"
  | "fries"
  | "group";

export interface OptionChoice {
  id: string;
  name: string;
  /** Added to the product's basePrice when selected. Negative for discounts (e.g. Water −30). */
  priceDelta: number;
  /** Pre-selected when the customise sheet opens / on quick add. */
  default?: boolean;
}

export interface OptionGroup {
  id: string;
  name: string;
  type: "single" | "multi";
  required: boolean;
  /** Minimum selections (0 for optional groups). */
  min: number;
  /** Maximum selections (1 for single). */
  max: number;
  /** Visual hint for OptionGroup: size tiles, chip row, or radio/checkbox rows. */
  display?: "tiles" | "chips" | "rows";
  options: OptionChoice[];
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  /** One-line description shown on the detail sheet. */
  description: string;
  /** Short caption shown on cards, e.g. "Salted · Coke". */
  caption: string;
  /** Price before option deltas. Show "from ₹X" when `hasFromPrice()` is true. */
  basePrice: number;
  prepMinutes: number;
  veg: boolean;
  kcal: number;
  tags: ProductTag[];
  /** Product ids for "Goes well with". */
  pairsWith: string[];
  available: boolean;
  /** Minutes after show start when a sold-out item is back. Only meaningful when available=false. */
  soldOutUntil?: number;
  /** Imported image URL (800×800 webp, studio backdrop). Missing → designed fallback. */
  image?: string;
  /** Alt text for the image. */
  imageAlt?: string;
  /** Icon for the designed fallback well. */
  icon: ProductIconKey;
  /** If false, "Add" opens the customise sheet instead of adding defaults. */
  quickAdd: boolean;
  optionGroups: OptionGroup[];
  serves?: number;
  allergens?: string[];
}

/** groupId → selected option ids */
export type Selections = Record<string, string[]>;

/* ---------- Movies & session ---------- */

export type PaletteToken =
  | "navy-950"
  | "navy-900"
  | "navy-800"
  | "gold-600"
  | "gold-500"
  | "gold-300"
  | "ivory-50"
  | "ivory-100"
  | "ink";

export type PosterMotif = "orbit" | "waves" | "stripes" | "orbs" | "sunburst";

export interface PosterSpec {
  /** Background colour token. */
  bg: PaletteToken;
  /** Foreground (motif + title) colour token. */
  fg: PaletteToken;
  motif: PosterMotif;
  /** Title broken into display lines for the typographic poster. */
  titleLines: string[];
}

export type Certificate = "U" | "UA" | "UA 13+" | "A";

export interface Movie {
  id: string;
  title: string;
  language: string;
  runtimeMin: number;
  certificate: Certificate;
  /** Audience rating out of 10. */
  rating: number;
  genres: string[];
  synopsis: string;
  /** Today's showtimes at this venue, display strings. */
  showtimes: string[];
  poster: PosterSpec;
}

export interface Theatre {
  id: string;
  name: string;
  location: string;
  /** Pickup counter that serves this screen. */
  counter: number;
}

export interface SeatSession {
  bookingId: string;
  theatreId: string;
  screen: string;
  row: string;
  seat: number;
  movieId: string;
}

/** Offsets in minutes relative to the show start (sessionAnchor). */
export interface SessionSchedule {
  intervalStartMin: number;
  intervalEndMin: number;
  showEndMin: number;
}

export type SessionPhase = "pre-show" | "in-show" | "interval" | "post-show";

export type ThemePreference = "auto" | "lobby" | "auditorium";
export type ResolvedTheme = "lobby" | "auditorium";

/* ---------- Cart & orders ---------- */

export interface CartLine {
  /** productId + serialised selections. Stable identity for a configuration. */
  key: string;
  productId: string;
  selections: Selections;
  quantity: number;
  /** basePrice + deltas, computed at add time. */
  unitPrice: number;
  /** Which group participant added it, when merged from a group order. */
  addedBy?: string;
}

export type Fulfilment = "pickup" | "seat";
export type Schedule = "asap" | "interval";
export type PaymentMethod = "upi" | "card" | "wallet" | "counter";

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  tax: number;
  deliveryFee: number;
  voucherDiscount: number;
  promoDiscount: number;
  pointsDiscount: number;
  /** voucher + promo + points actually applied (capped so total ≥ 0). */
  discount: number;
  total: number;
  /** Prep estimate in minutes (max of lines). */
  prepMinutes: number;
}

export interface OrderLine {
  key: string;
  productId: string;
  name: string;
  selections: Selections;
  /** Human summary, e.g. "Large · Salted · Coke". */
  summary: string;
  quantity: number;
  unitPrice: number;
  image?: string;
  icon: ProductIconKey;
  veg: boolean;
}

export type OrderStatus =
  | "awaiting_payment"
  | "scheduled"
  | "placed"
  | "preparing"
  | "ready"
  | "on_the_way"
  | "collected"
  | "delivered"
  | "expired"
  | "cancelled";

export interface Order {
  /** "CF" + 5 digits. Generated once; used everywhere incl. the counter QR. */
  id: string;
  /** "A" + 3 digits. Generated once. */
  token: string;
  items: OrderLine[];
  totals: CartTotals;
  paymentMethod: PaymentMethod;
  fulfilment: Fulfilment;
  schedule: Schedule;
  /** Absolute app-time ms the order should be ready for (interval start), when scheduled. */
  scheduledFor?: number;
  counter: number;
  /** e.g. "G12" */
  seatLabel: string;
  screen: string;
  /** Scaled durations (ms of real time) captured at creation. */
  acceptMs: number;
  prepMs: number;
  deliveryMs: number;

  /* Timestamps, app-time ms (Date.now() + clockOffsetMs). Status is derived from these. */
  placedAt: number;
  paidAt?: number;
  prepStartAt?: number;
  readyAt?: number;
  /** Seat delivery: when it reaches the seat (auto). */
  deliveredAt?: number;
  /** Pickup: set by markCollected. Seat: set by markCollected ("Got it") or equals deliveredAt. */
  collectedAt?: number;
  /** Counter QR validity. */
  expiresAt?: number;
  cancelledAt?: number;

  /* Bookkeeping */
  voucherId?: string;
  /** Promo code applied at checkout (lets "Change payment method" restore it). */
  promoCode?: string;
  pointsRedeemed: number;
  pointsEarned?: number;
  /** Set once the ready alert fired (prevents repeats across reloads). */
  readyAnnouncedAt?: number;
  /** Set once collection was settled (points awarded). */
  settledAt?: number;
  rating?: { stars: number; tags: string[]; at: number };
  /** Past orders seeded on first run. */
  seeded?: boolean;
}

export interface OrderStep {
  key: "placed" | "preparing" | "ready" | "done";
  label: string;
  state: "done" | "current" | "upcoming";
  /** Actual time if done/current, estimate otherwise (app-time ms). */
  at?: number;
  estimated: boolean;
}

/* ---------- Loyalty ---------- */

export type TierId = "blue" | "gold" | "grandeur" | "legacy";

export interface Tier {
  id: TierId;
  name: string;
  min: number;
  perks: string[];
}

export type VoucherBenefit =
  | { kind: "flat"; amount: number; minSpend?: number; category?: ProductCategory }
  | { kind: "free-item"; productId: string }
  | { kind: "perk" };

export interface RewardDef {
  id: string;
  name: string;
  description: string;
  points: number;
  icon: "popcorn" | "tag" | "gift" | "armchair" | "cup" | "ice-cream";
  benefit: VoucherBenefit;
  /** Voucher validity in days. */
  validDays: number;
}

export interface Voucher {
  id: string;
  rewardId: string;
  title: string;
  code: string;
  benefit: VoucherBenefit;
  createdAt: number;
  expiresAt: number;
  usedAt?: number;
  usedOrderId?: string;
}

export interface LoyaltyActivity {
  id: string;
  kind: "earned" | "redeemed" | "bonus" | "refund";
  label: string;
  /** Signed delta. */
  points: number;
  at: number;
  orderId?: string;
}

/* ---------- Notifications ---------- */

export type NotificationKind = "order" | "ready" | "points" | "offer" | "system";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  at: number;
  read: boolean;
  /** In-app route to open. */
  href?: string;
}

/* ---------- User ---------- */

export interface UserProfile {
  status: "guest" | "member";
  name: string | null;
  phone: string | null;
}

/* ---------- Group ordering ---------- */

export interface GroupParticipant {
  id: string;
  name: string;
  seat: string;
  isHost: boolean;
  /** ms after group creation when they join (scripted). 0 for host. */
  joinAfterMs: number;
}

export interface GroupItem {
  id: string;
  participantId: string;
  productId: string;
  selections: Selections;
  quantity: number;
  unitPrice: number;
  /** ms after group creation when it appears (scripted). Host items: absolute addedAt used instead. */
  addAfterMs?: number;
  addedAt?: number;
}

export interface GroupOrder {
  id: string;
  createdAt: number;
  status: "open" | "merged" | "closed";
  participants: GroupParticipant[];
  items: GroupItem[];
  /** Ids of scripted items the host removed. */
  removedItemIds: string[];
  /** Settle-up mode chosen by the host (default "host" = pay for everyone). */
  split?: "host" | "even";
  /** App time the split-evenly payment requests were sent. */
  splitRequestedAt?: number;
}
