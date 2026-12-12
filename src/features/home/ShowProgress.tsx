import type { SessionTimeline } from "@/store/selectors";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";

export interface ShowProgressProps {
  timeline: SessionTimeline;
  /** hero: on the navy slab · surface: on cards and sheets */
  tone?: "hero" | "surface";
  /** Time labels under the bar (start · interval · end). */
  labels?: boolean;
  className?: string;
}

const TONES = {
  hero: {
    track: "bg-on-hero/15",
    fill: "bg-on-hero/55",
    interval: "bg-hero-accent",
    head: "bg-hero-accent",
    ring: "ring-hero",
    label: "text-on-hero-2",
  },
  surface: {
    track: "bg-tonal-strong",
    fill: "bg-fg/40",
    interval: "bg-mark",
    head: "bg-primary",
    ring: "ring-surface-raised",
    label: "text-fg-2",
  },
};

const pct = (v: number) => `${(Math.min(1, Math.max(0, v)) * 100).toFixed(3)}%`;

/**
 * The show as a line: elapsed fill, the interval as a gold segment and a live playhead
 * that glides forward every second.
 */
export function ShowProgress({ timeline: t, tone = "hero", labels = true, className }: ShowProgressProps) {
  const c = TONES[tone];
  const elapsedMin = Math.max(0, Math.round((t.progress * (t.showEnd - t.showStart)) / 60_000));
  const totalMin = Math.round((t.showEnd - t.showStart) / 60_000);
  const live = t.phase === "in-show" || t.phase === "interval";
  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-label="Show progress"
        aria-valuemin={0}
        aria-valuemax={totalMin}
        aria-valuenow={elapsedMin}
        aria-valuetext={`${elapsedMin} of ${totalMin} minutes. Interval at ${formatClock(t.intervalStart)}`}
        className={cn("relative h-1 rounded-full", c.track)}
      >
        <div
          className={cn("absolute inset-y-0 left-0 rounded-full transition-[width] duration-1000 ease-linear", c.fill)}
          style={{ width: pct(t.progress) }}
        />
        <div
          className={cn("absolute -inset-y-px rounded-full", c.interval)}
          style={{ left: pct(t.intervalStartAt), width: pct(t.intervalEndAt - t.intervalStartAt) }}
        />
        <span
          aria-hidden
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-1000 ease-linear"
          style={{ left: pct(t.progress) }}
        >
          {live && <span className={cn("absolute inset-0 rounded-full animate-pulse-ring", c.head)} />}
          <span className={cn("absolute inset-0 rounded-full ring-2", c.head, c.ring)} />
        </span>
      </div>
      {labels && (
        <div className={cn("relative mt-2 h-4 text-caption tnum", c.label)}>
          <span className="absolute left-0">{formatClock(t.showStart)}</span>
          <span className="absolute whitespace-nowrap" style={{ left: pct(t.intervalStartAt) }}>
            Interval {formatClock(t.intervalStart)}
          </span>
          <span className="absolute right-0">{formatClock(t.showEnd)}</span>
        </div>
      )}
    </div>
  );
}
