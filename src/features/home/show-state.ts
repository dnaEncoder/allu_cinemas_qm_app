/* Phase-aware copy for the live session clock (Home session card, Seat sheet, ticket pass). */
import type { SessionPhase } from "@/types";
import type { SessionTimeline } from "@/store/selectors";
import { getCounterLoad } from "@/store/selectors";
import { formatClock } from "@/lib/format";

export type ShowUrgency = "calm" | "soon" | "now" | "done";

export interface ShowState {
  phase: SessionPhase;
  /** Overline: "In show", "Interval", … */
  label: string;
  /** Words before the countdown: "Interval in". */
  lead: string;
  /** Countdown target (app-time ms), or null when nothing is counting. */
  countdownTo: number | null;
  /** Screen-reader suffix for the countdown: "until the interval". */
  countdownLabel: string;
  /** Second line: the practical advice. */
  detail: string;
  urgency: ShowUrgency;
  /** Main action for this moment. */
  cta: { label: string; to: string };
}

/** What the clock means right now, in words. */
export function getShowState(t: SessionTimeline, now: number): ShowState {
  const load = getCounterLoad(t, now);
  const seat = `${t.session.row}${t.session.seat}`;

  if (t.phase === "pre-show") {
    return {
      phase: t.phase,
      label: "Before the show",
      lead: "Show starts in",
      countdownTo: t.showStart,
      countdownLabel: "until the show starts",
      detail: "Order now and collect it before the lights go down",
      urgency: "calm",
      cta: { label: "Order before the show", to: "/menu" },
    };
  }

  if (t.phase === "interval") {
    return {
      phase: t.phase,
      label: "Interval now",
      lead: "Interval ends in",
      countdownTo: t.intervalEnd,
      countdownLabel: "left in the interval",
      detail: load.label,
      urgency: "now",
      cta: { label: "Order now", to: "/menu" },
    };
  }

  if (t.phase === "post-show") {
    return {
      phase: t.phase,
      label: "Show ended",
      lead: "Thanks for watching",
      countdownTo: null,
      countdownLabel: "",
      detail: `${t.movie?.title ?? "The show"} ended at ${formatClock(t.showEnd)}`,
      urgency: "done",
      cta: { label: "See your orders", to: "/orders" },
    };
  }

  // in-show, before the interval
  if (t.msToInterval != null) {
    const pastOrderBy = t.orderBy != null && now >= t.orderBy;
    return {
      phase: t.phase,
      label: "Now playing",
      lead: "Interval in",
      countdownTo: t.intervalStart,
      countdownLabel: "until the interval",
      detail: pastOrderBy
        ? `Kitchen's filling up · order now, ready in about ${load.waitMin} min`
        : `Order by ${formatClock(t.orderBy ?? t.intervalStart)} to have it ready`,
      urgency: pastOrderBy ? "soon" : "calm",
      cta: { label: "Order for the interval", to: "/menu" },
    };
  }

  // in-show, second half
  return {
    phase: t.phase,
    label: "Second half",
    lead: "Ends in",
    countdownTo: t.showEnd,
    countdownLabel: "until the show ends",
    detail: `Still peckish? We'll bring it to ${seat}`,
    urgency: "calm",
    cta: { label: "Order to your seat", to: "/menu" },
  };
}

/** The interval deal shows in the 30 minutes before the interval and during it. */
export function shouldShowIntervalDeal(t: SessionTimeline | null): boolean {
  if (!t) return false;
  if (t.phase === "interval") return true;
  return t.phase === "in-show" && t.msToInterval != null && t.msToInterval <= 30 * 60_000;
}
