/* Seat-linking helpers for onboarding and the Seat sheet. They go through the store,
   so every screen that reads the session (menu seat pill, checkout, tickets) updates. */
import type { SeatSession } from "@/types";
import { DEMO_BOOKINGS, findBooking } from "@/data/session";
import { useAppStore } from "@/store";

/** Normalised booking reference: upper-case, no spaces or dashes. */
export function normaliseBookingId(input: string): string {
  return input.trim().toUpperCase().replace(/[\s-]/g, "");
}

export const MIN_BOOKING_ID_LENGTH = 6;

export interface ResolvedBooking {
  booking: SeatSession;
  /** True when the reference matched one of the demo bookings exactly. */
  known: boolean;
}

/**
 * Looks a booking reference up. Demo IDs resolve exactly; any other reference of 6+
 * characters resolves to a stable demo seat (so the prototype accepts real-looking IDs)
 * while keeping the reference the person typed.
 */
export function resolveBooking(input: string): ResolvedBooking | null {
  const id = normaliseBookingId(input);
  if (id.length < MIN_BOOKING_ID_LENGTH) return null;
  const exact = findBooking(id);
  if (exact) return { booking: exact, known: true };
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const base = DEMO_BOOKINGS[hash % DEMO_BOOKINGS.length];
  return { booking: { ...base, bookingId: id }, known: false };
}

/** Links the resolved booking as the current session. Returns the linked session. */
export function linkResolvedBooking({ booking, known }: ResolvedBooking): SeatSession | null {
  const state = useAppStore.getState();
  // linkSession only knows the demo IDs; link the underlying seat, then keep the typed reference.
  const demoId = known ? booking.bookingId : DEMO_BOOKINGS.find((b) => b.movieId === booking.movieId)?.bookingId;
  const linked = state.linkSession(demoId);
  if (!linked) return null;
  if (!known) useAppStore.setState((s) => (s.session ? { session: { ...s.session, bookingId: booking.bookingId } } : {}));
  return useAppStore.getState().session;
}

/** Moves to another seat in the same show (the show clock is untouched). */
export function moveSeat(row: string, seat: number): void {
  useAppStore.setState((s) => (s.session ? { session: { ...s.session, row, seat } } : {}));
}

/** Rows and seats offered by the manual seat picker. */
export const SEAT_ROWS = ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "M"];
export const SEATS_PER_ROW = 18;

/** Payload printed on the seat-back QR (what the scanner "reads"). */
export function seatQrValue(session: Pick<SeatSession, "bookingId" | "screen" | "row" | "seat">): string {
  return `ALLU|${session.bookingId}|${session.screen}|${session.row}${session.seat}`;
}
