import type { StateCreator } from "zustand";
import type {
  AppNotification,
  CartLine,
  Fulfilment,
  GroupOrder,
  LoyaltyActivity,
  Order,
  PaymentMethod,
  Schedule,
  SeatSession,
  Selections,
  ThemePreference,
  UserProfile,
  Voucher,
} from "@/types";

/* ---------- session ---------- */
export interface SessionSlice {
  onboarded: boolean;
  session: SeatSession | null;
  /** App-time ms of show start. Set when a seat is first linked (show started ~40 min ago). */
  sessionAnchor: number | null;
  /** Demo clock offset added to Date.now(). */
  clockOffsetMs: number;
  /** Multiplier for kitchen/delivery durations (0.15 → a 6-min item is ready in ~55s). */
  timeScale: number;
  themePreference: ThemePreference;

  /** Link a booking (default demo booking if omitted). Returns null if the id is unknown. */
  linkSession: (bookingId?: string) => SeatSession | null;
  completeOnboarding: () => void;
  /** Re-anchor the show so it started ~40 min ago (demo). */
  restartShow: () => void;
  setThemePreference: (pref: ThemePreference) => void;
  setTimeScale: (scale: number) => void;
  /** Move the demo clock forward/back by ms. */
  shiftClock: (ms: number) => void;
  resetClock: () => void;
}

/* ---------- cart ---------- */
export interface CartSlice {
  cartLines: CartLine[];
  fulfilment: Fulfilment;
  schedule: Schedule;
  appliedVoucherId: string | null;
  promoCode: string | null;
  pointsToRedeem: number;
  /** Selected / last-used payment method. */
  paymentMethod: PaymentMethod;

  /** Add a configuration (defaults if `selections` omitted). Merges into an existing identical line. */
  addToCart: (productId: string, selections?: Selections, quantity?: number) => CartLine | null;
  /** Set quantity; 0 removes the line. */
  setLineQuantity: (key: string, quantity: number) => void;
  incrementLine: (key: string) => void;
  decrementLine: (key: string) => void;
  /** Remove and return the removed line (for Undo via restoreLine). */
  removeLine: (key: string) => CartLine | undefined;
  restoreLine: (line: CartLine) => void;
  /** Replace a line's selections (edit from customise sheet). Merges if it collides with another line. */
  updateLineSelections: (key: string, selections: Selections) => void;
  clearCart: () => void;
  setFulfilment: (f: Fulfilment) => void;
  setSchedule: (s: Schedule) => void;
  /** Apply (or clear with null) a voucher from loyalty. */
  applyVoucher: (voucherId: string | null) => { ok: boolean; message: string };
  applyPromo: (code: string) => { ok: boolean; message: string };
  removePromo: () => void;
  /** Points to burn at checkout (rounded to POINTS_STEP, capped to balance). */
  setPointsToRedeem: (points: number) => void;
  setPaymentMethod: (m: PaymentMethod) => void;
}

/* ---------- orders ---------- */
export type PaymentResult =
  | { ok: true; order: Order }
  | { ok: false; error: string };

export interface OrdersSlice {
  /** Newest first. */
  orders: Order[];

  /** Create an order from the cart. Counter → awaiting_payment with a 5-min QR. Clears the cart. */
  placeOrder: (method: PaymentMethod) => Order | null;
  /** Simulated online payment (~1.4s). Honours demo forcePaymentFailure. */
  payAndPlaceOrder: (method: Exclude<PaymentMethod, "counter">) => Promise<PaymentResult>;
  confirmCounterPayment: (orderId: string) => void;
  /** Pickup collected / seat "Got it". Awards points (idempotent). */
  markCollected: (orderId: string) => void;
  /** Award points + notify once for a collected/delivered order. Idempotent. Called by the watcher. */
  settleOrder: (orderId: string) => void;
  markReadyAnnounced: (orderId: string) => void;
  /** Refill the cart from an order. Returns number of lines added. */
  reorder: (orderId: string) => number;
  rateOrder: (orderId: string, stars: number, tags?: string[]) => void;
  /** Only while awaiting_payment / scheduled / placed. Restores voucher and points. */
  cancelOrder: (orderId: string) => boolean;
  /** Extend the counter QR by 5 min. Same id and token. */
  refreshQr: (orderId: string) => void;
}

/* ---------- loyalty ---------- */
export interface LoyaltySlice {
  /** Spendable balance. */
  points: number;
  /** Earned points (never reduced by redemptions). Tier is computed from this. */
  statusPoints: number;
  vouchers: Voucher[];
  loyaltyActivity: LoyaltyActivity[];

  redeemReward: (rewardId: string) => { ok: true; voucher: Voucher } | { ok: false; reason: string };
  /** Low-level: add/subtract points and log activity. Earned/bonus also raise statusPoints. */
  addPoints: (delta: number, label: string, kind: LoyaltyActivity["kind"], orderId?: string) => void;
}

/* ---------- notifications ---------- */
export interface NotificationsSlice {
  notifications: AppNotification[];
  /** sessionAnchor for which the interval deal was already sent. */
  intervalDealSentFor: number | null;

  pushNotification: (n: Omit<AppNotification, "id" | "at" | "read"> & { at?: number }) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  markIntervalDealSent: (anchor: number) => void;
}

/* ---------- user ---------- */
/** Device preferences set on the You screen. */
export interface UserPreferences {
  /** Play the chime when an order turns ready / on the way. */
  alertSound: boolean;
  /** Vibrate (where supported) when an order turns ready / on the way. */
  alertVibration: boolean;
  /** Menu opens with the Veg filter on. */
  vegOnly: boolean;
}

export interface UserSlice {
  user: UserProfile;
  favourites: string[];
  preferences: UserPreferences;
  /** Phone digits (10) → name, for accounts that signed in on this device ("welcome back"). */
  knownMembers: Record<string, string>;

  signIn: (name: string, phone: string) => void;
  signOut: () => void;
  /** Returns the new favourite state. */
  toggleFavourite: (productId: string) => boolean;
  setPreference: <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => void;
}

/* ---------- group ---------- */
export interface GroupSlice {
  group: GroupOrder | null;

  /** Start (or restart) a group order. Scripted friends join over the next ~20s. Returns the id. */
  startGroup: () => string;
  addGroupItem: (productId: string, selections?: Selections, quantity?: number) => void;
  removeGroupItem: (itemId: string) => void;
  /** Merge everyone's visible items into the cart. Returns number of items merged. */
  mergeGroupIntoCart: () => number;
  endGroup: () => void;
  /** How the host settles up: pay for everyone, or split evenly (requests the others' shares). */
  setGroupSplit: (mode: "host" | "even") => void;
  /** Simulated payment requests to the other participants (split evenly). */
  sendSplitRequests: () => void;
}

/* ---------- ui (not persisted) ---------- */
export type ToastTone = "neutral" | "success" | "error";

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface Toast {
  id: string;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
  durationMs: number;
}

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  action?: ToastAction;
  /** Default 3200ms; 5000ms when there is an action. */
  durationMs?: number;
}

/**
 * Sheet controller. Add a new sheet by extending this union,
 * creating `src/sheets/<Name>Sheet.tsx` and registering it in `src/sheets/registry.ts`.
 */
export type SheetSpec =
  | { type: "product"; productId: string; /** edit an existing cart line */ lineKey?: string; /** add to the group order instead of the cart */ target?: "cart" | "group" }
  | { type: "payment" }
  | { type: "offers" }
  | { type: "help"; orderId?: string }
  | { type: "seat" }
  | { type: "sign-in" };

export type SheetType = SheetSpec["type"];

export interface UiSlice {
  toasts: Toast[];
  sheet: SheetSpec | null;
  readyAlertOrderId: string | null;
  /** Increments on every add-to-cart; the cart bar bumps when it changes. */
  cartBump: number;

  showToast: (t: ToastInput) => string;
  dismissToast: (id: string) => void;
  openSheet: (spec: SheetSpec) => void;
  closeSheet: () => void;
  showReadyAlert: (orderId: string) => void;
  dismissReadyAlert: () => void;
}

/* ---------- demo ---------- */
export interface DemoSlice {
  demoOpen: boolean;
  forcePaymentFailure: boolean;

  setDemoOpen: (open: boolean) => void;
  setForcePaymentFailure: (on: boolean) => void;
  /** +ms on the demo clock (e.g. 5 * 60_000). */
  jumpClock: (ms: number) => void;
  /** Move the clock to just after the interval starts. */
  jumpToInterval: () => void;
  /** Make an order ready now (latest active order if no id). */
  forceOrderReady: (orderId?: string) => void;
  /** Expire the counter QR (latest awaiting_payment order if no id). */
  expireQr: (orderId?: string) => void;
  /** Wipe persisted state and return to first run. */
  resetEverything: () => void;
}

export type AppState = SessionSlice &
  CartSlice &
  OrdersSlice &
  LoyaltySlice &
  NotificationsSlice &
  UserSlice &
  GroupSlice &
  UiSlice &
  DemoSlice;

export type SliceCreator<T> = StateCreator<AppState, [["zustand/persist", unknown]], [], T>;
