/* The app clock. `?now=2026-12-11T19:42` freezes it (deterministic screenshots, demo at 7:42 PM on a
   Friday); otherwise it follows the wall clock and ticks every 15 s. `offsetMs` lets the propagation
   panel (and demos) advance time without touching the URL. */
import { useEffect } from "react";
import { create } from "zustand";

export const TICK_MS = 15_000;

interface ClockState {
  /** Frozen app time from the `now` param, or null for the wall clock. */
  fixedNow: number | null;
  offsetMs: number;
  /** Bumped every tick when not frozen, so subscribers re-render. */
  tick: number;
  setFixed: (ms: number | null) => void;
  shift: (ms: number) => void;
  resetOffset: () => void;
}

export const useClock = create<ClockState>((set) => ({
  fixedNow: null,
  offsetMs: 0,
  tick: 0,
  setFixed: (fixedNow) => set((s) => (s.fixedNow === fixedNow ? s : { fixedNow })),
  shift: (ms) => set((s) => ({ offsetMs: s.offsetMs + ms })),
  resetOffset: () => set({ offsetMs: 0 }),
}));

/** Current app time (ms). Safe to call outside React. */
export function appNow(): number {
  const s = useClock.getState();
  const base = s.fixedNow ?? Math.floor(Date.now() / TICK_MS) * TICK_MS;
  return base + s.offsetMs;
}

/** Parse "2026-12-11T19:42" (local) → ms, or null. */
export function parseNowParam(v: string | null): number | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(v.trim());
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

/** Local ISO date of an app time. A trading day runs to 02:00, so 00:00–01:59 still belongs to yesterday. */
export function tradingIsoOf(ms: number): string {
  const d = new Date(ms - 2 * 3_600_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Subscribe to app time; drives the 15-second live tick when the clock is not frozen. */
export function useAppNow(): number {
  const fixed = useClock((s) => s.fixedNow);
  useClock((s) => s.offsetMs);
  useClock((s) => s.tick);
  useEffect(() => {
    if (fixed != null) return;
    const id = window.setInterval(() => useClock.setState((s) => ({ tick: s.tick + 1 })), TICK_MS);
    return () => window.clearInterval(id);
  }, [fixed]);
  return appNow();
}
