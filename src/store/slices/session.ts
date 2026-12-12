import type { SessionSlice, SliceCreator } from "../types";
import { DEFAULT_BOOKING, findBooking } from "@/data/session";
import { freshSessionAnchor } from "../selectors";
import { appNow } from "../clock";

export const DEFAULT_TIME_SCALE = 0.15;

export const sessionInitial = () => ({
  onboarded: false,
  session: null,
  sessionAnchor: null,
  clockOffsetMs: 0,
  timeScale: DEFAULT_TIME_SCALE,
  themePreference: "auto" as const,
});

export const createSessionSlice: SliceCreator<SessionSlice> = (set, get) => ({
  ...sessionInitial(),

  linkSession: (bookingId) => {
    const booking = bookingId ? findBooking(bookingId) : DEFAULT_BOOKING;
    if (!booking) return null;
    const state = get();
    const sameShow = state.session?.movieId === booking.movieId && state.sessionAnchor != null;
    set({
      session: { ...booking },
      sessionAnchor: sameShow ? state.sessionAnchor : freshSessionAnchor(appNow(state)),
    });
    return booking;
  },

  completeOnboarding: () => {
    if (!get().session) get().linkSession();
    set({ onboarded: true });
  },

  restartShow: () => set({ clockOffsetMs: 0, sessionAnchor: freshSessionAnchor(Date.now()) }),

  setThemePreference: (themePreference) => set({ themePreference }),

  setTimeScale: (scale) => set({ timeScale: Math.min(1, Math.max(0.02, scale)) }),

  shiftClock: (ms) => set((s) => ({ clockOffsetMs: s.clockOffsetMs + ms })),

  resetClock: () => set({ clockOffsetMs: 0 }),
});
