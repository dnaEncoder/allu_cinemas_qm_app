import type { SeatSession, SessionSchedule, Theatre } from "@/types";

export const THEATRE: Theatre = {
  id: "allu-kokapet",
  name: "Allu Cinemas",
  location: "Kokapet, Hyderabad",
  counter: 3,
};

/**
 * Demo bookings. The first is what "Scan seat QR" links to.
 * Entering one of these booking IDs on /welcome links that seat.
 */
export const DEMO_BOOKINGS: SeatSession[] = [
  { bookingId: "ALU48213", theatreId: THEATRE.id, screen: "Screen 1", row: "G", seat: 12, movieId: "kalki-2898-ad" },
  { bookingId: "ALU51907", theatreId: THEATRE.id, screen: "Screen 2", row: "H", seat: 7, movieId: "devara-part-1" },
  { bookingId: "ALU30566", theatreId: THEATRE.id, screen: "Screen 3", row: "D", seat: 4, movieId: "inside-out-2" },
];

export const DEFAULT_BOOKING = DEMO_BOOKINGS[0];

export function findBooking(bookingId: string): SeatSession | undefined {
  const id = bookingId.trim().toUpperCase().replace(/\s|-/g, "");
  return DEMO_BOOKINGS.find((b) => b.bookingId === id);
}

/** "G12" */
export function seatLabel(session: Pick<SeatSession, "row" | "seat">): string {
  return `${session.row}${session.seat}`;
}

/** When first linked, the show started this long ago… */
export const LINK_SHOW_STARTED_AGO_MIN = 40;

/** Interval timing relative to show start. Show end = runtime + interval length. */
export function scheduleFor(runtimeMin: number): SessionSchedule {
  const intervalStartMin = 60; // → interval begins ~20 min after linking
  const intervalEndMin = 75; // 15-minute interval
  return { intervalStartMin, intervalEndMin, showEndMin: runtimeMin + (intervalEndMin - intervalStartMin) };
}

/** Kitchen guidance: order this many minutes before the interval to skip the queue. */
export const ORDER_BY_LEAD_MIN = 8;

/** Seat delivery fee (₹). */
export const SEAT_DELIVERY_FEE = 30;
/** GST on food (5%). */
export const TAX_RATE = 0.05;
/** Promo code accepted at checkout. */
export const PROMO_CODE = "ALLU10";
export const PROMO_RATE = 0.1;
export const PROMO_MAX = 150;

/** Promo codes accepted at checkout (ALLU10 is PROMO_CODE). `expired` codes are recognised but refused. */
export interface PromoDef {
  code: string;
  /** Short benefit line, e.g. "10% off up to ₹150". */
  title: string;
  /** Terms line shown under the title. */
  terms: string;
  kind: "percent" | "flat";
  /** percent: 0..1 · flat: rupees */
  value: number;
  /** Cap for percent codes (₹). */
  max?: number;
  /** Minimum item total (₹). */
  minSpend?: number;
  /** Listed in the Offers sheet (others must be typed). */
  listed: boolean;
  /** Display string when the code has ended. */
  expired?: string;
}

export const PROMOS: PromoDef[] = [
  { code: PROMO_CODE, title: "10% off up to ₹150", terms: "On any food order at Allu Cinemas", kind: "percent", value: PROMO_RATE, max: PROMO_MAX, listed: true },
  { code: "INTERVAL50", title: "Flat ₹50 off", terms: "On orders above ₹349", kind: "flat", value: 50, minSpend: 349, listed: true },
  { code: "FIRSTSHOW", title: "Flat ₹75 off", terms: "Your first order of the day, above ₹499", kind: "flat", value: 75, minSpend: 499, listed: false },
  { code: "DIWALI25", title: "25% off", terms: "Diwali week", kind: "percent", value: 0.25, max: 200, listed: false, expired: "3 Nov" },
];

export function findPromo(code: string): PromoDef | undefined {
  const c = code.trim().toUpperCase().replace(/\s/g, "");
  return PROMOS.find((p) => p.code === c);
}
/** Counter QR validity. */
export const COUNTER_QR_VALID_MS = 5 * 60_000;
