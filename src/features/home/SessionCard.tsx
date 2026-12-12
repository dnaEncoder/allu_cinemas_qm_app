import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, ScanLine } from "lucide-react";
import type { SessionTimeline } from "@/store/selectors";
import { cn } from "@/lib/cn";
import { quick } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useNow } from "@/store/hooks";
import { Card } from "@/components/ui/Card";
import { Countdown } from "@/components/ui/Countdown";
import { PosterArt } from "@/components/ui/PosterArt";
import { buttonClasses } from "@/components/ui/button-styles";
import { ShowProgress } from "./ShowProgress";
import { getShowState } from "./show-state";

/** Home's one navy slab: tonight's show, the live clock and the action that fits this moment. */
export function SessionCard({ timeline: t }: { timeline: SessionTimeline }) {
  const now = useNow();
  const openSheet = useAppStore((s) => s.openSheet);
  const state = getShowState(t, now);
  const movie = t.movie;
  const live = t.phase === "in-show" || t.phase === "interval";

  return (
    <Card tone="hero" radius="lg" padding="lg" elevation={1} interactive className="isolate overflow-hidden">
      {/* soft gold wash from the top-right, like a projector spill */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-20 -z-10 size-64 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--hero-accent)_18%,transparent),transparent)]"
      />
      <div className="flex gap-4">
        {movie && <PosterArt movie={movie} showMeta={false} className="w-16 shrink-0 self-start ring-1 ring-on-hero/10" />}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-overline text-on-hero-2">
            {live && (
              <span aria-hidden className="relative flex size-1.5">
                <span className="absolute inset-0 rounded-full bg-hero-accent animate-pulse-ring" />
                <span className="relative size-1.5 rounded-full bg-hero-accent" />
              </span>
            )}
            {state.label}
          </p>
          <h2 className="mt-1 text-title-2 text-on-hero">
            {/* Stretched button: the whole card opens Seat & show; the CTA sits above it. */}
            <button
              type="button"
              onClick={() => openSheet({ type: "seat" })}
              aria-label={`${movie?.title ?? "Your show"}, ${t.session.screen}, seat ${t.session.row}${t.session.seat}. Seat and show details`}
              className="text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-focus"
            >
              {movie?.title ?? "Your show"}
            </button>
          </h2>
          <p className="mt-1 text-label text-on-hero-2">
            {t.session.screen} · Row {t.session.row} · Seat&nbsp;{t.session.seat}
            <ChevronRight size={16} strokeWidth={2} aria-hidden className="ml-0.5 inline align-[-3px] opacity-70" />
          </p>
        </div>
      </div>

      <ShowProgress timeline={t} tone="hero" className="pointer-events-none mt-5" />

      <p className="sr-only" aria-live="polite">
        {state.label}. {state.detail}
      </p>
      <div className="pointer-events-none mt-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={`${state.phase}-${state.lead}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={quick}>
            <p className="flex items-baseline gap-2 text-headline text-on-hero">
              {state.lead}
              {state.countdownTo != null && (
                <Countdown to={state.countdownTo} label={state.countdownLabel} className="price text-title-3 text-hero-accent" />
              )}
            </p>
            <p className={cn("mt-0.5 text-label", state.urgency === "soon" || state.urgency === "now" ? "text-on-hero" : "text-on-hero-2")}>
              {state.detail}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      <Link
        to={state.cta.to}
        className={
          state.urgency === "done"
            ? "relative z-10 mt-5 flex h-13 w-full items-center justify-between rounded-md bg-on-hero/10 px-6 text-headline text-on-hero transition-transform duration-(--dur-instant) ease-snap active:scale-[0.97] active:bg-on-hero/20"
            : buttonClasses({ variant: "accent", fullWidth: true, className: "relative z-10 mt-5 justify-between" })
        }
      >
        {state.cta.label}
        <ChevronRight size={20} strokeWidth={2} aria-hidden />
      </Link>
    </Card>
  );
}

/** Shown when no seat is linked yet. */
export function LinkSeatCard() {
  const openSheet = useAppStore((s) => s.openSheet);
  return (
    <Card tone="hero" radius="lg" padding="lg" className="overflow-hidden">
      <p className="text-overline text-on-hero-2">No seat linked</p>
      <h2 className="mt-1 text-title-2 text-on-hero">Link your seat to start</h2>
      <p className="mt-1 text-body text-on-hero-2">Scan the QR on your seat so we know where to bring it, and when.</p>
      <button
        type="button"
        onClick={() => openSheet({ type: "seat" })}
        className={buttonClasses({ variant: "accent", fullWidth: true, className: "mt-5" })}
      >
        <ScanLine size={20} strokeWidth={1.75} aria-hidden />
        Link your seat
      </button>
    </Card>
  );
}
