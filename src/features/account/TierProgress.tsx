/* Tier progress: one progress element (the ladder track) plus a rail of tier
   cards with perks. Tier comes from status points (earned, never spent). */
import { useLayoutEffect, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, Lock } from "lucide-react";
import { TIERS } from "@/data/rewards";
import type { TierInfo } from "@/store/selectors";
import { cn } from "@/lib/cn";
import { formatPoints } from "@/lib/format";
import { celebrate } from "@/lib/motion";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatusChip } from "@/components/ui/StatusChip";

export function TierProgress({ info, statusPoints }: { info: TierInfo; statusPoints: number }) {
  const reduce = useReducedMotion();
  const currentIdx = TIERS.findIndex((t) => t.id === info.tier.id);
  // The track is four equal stops; fill = completed segments + progress in the current one.
  const segments = TIERS.length - 1;
  const fill = info.next ? (currentIdx + info.progress) / segments : 1;
  const railRef = useRef<HTMLUListElement>(null);

  // Open the perks rail on the current tier (no animation; it's initial placement).
  useLayoutEffect(() => {
    const rail = railRef.current;
    const card = rail?.children[currentIdx] as HTMLElement | undefined;
    if (rail && card) rail.scrollLeft = card.offsetLeft - rail.offsetLeft - 20;
  }, [currentIdx]);

  return (
    <section aria-labelledby="tier-heading">
      <SectionHeader
        id="tier-heading"
        title="Your tier"
        subtitle={`${formatPoints(statusPoints)} status points · redeeming never lowers your tier`}
      />
      <div className="rounded-md border border-hairline bg-surface p-4">
        <p className="text-headline text-fg">
          {info.next ? (
            <>
              <span className="price tnum">{formatPoints(info.pointsToNext)}</span> points to{" "}
              <span className="font-display">{info.next.name}</span>
            </>
          ) : (
            <>You've reached Legacy, our highest tier</>
          )}
        </p>
        <p className="mt-0.5 text-caption text-fg-2">
          {info.next ? `About ${Math.ceil(info.pointsToNext / 30)} interval orders away` : "Thank you for being with us"}
        </p>

        {/* Ladder track */}
        <div
          className="relative mt-5 mb-1 px-2.5"
          role="progressbar"
          aria-label={`Progress to ${info.next?.name ?? "top tier"}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(info.progress * 100)}
        >
          <div className="relative h-1.5 rounded-full bg-tonal-strong">
            <motion.div
              className="absolute inset-y-0 left-0 rounded-full bg-accent"
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${fill * 100}%` }}
              transition={{ ...celebrate, delay: 0.15 }}
            />
          </div>
          <ol className="absolute inset-x-2.5 -top-1.75 flex justify-between">
            {TIERS.map((t, i) => {
              const reached = i <= currentIdx;
              return (
                <li key={t.id} className="relative flex w-0 justify-center">
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded-full border-2",
                      reached ? "border-accent bg-accent text-on-accent" : "border-hairline bg-surface text-fg-3",
                      i === currentIdx && "ring-4 ring-accent/25",
                    )}
                  >
                    {reached ? <Check size={12} strokeWidth={3} aria-hidden /> : <span className="size-1.5 rounded-full bg-fg-3/50" />}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        <ol className="mt-4 flex justify-between px-0" aria-hidden>
          {TIERS.map((t, i) => (
            <li
              key={t.id}
              className={cn("flex w-0 flex-1 flex-col", i === 0 ? "items-start" : i === TIERS.length - 1 ? "items-end" : "items-center")}
            >
              <span className={cn("text-label", i === currentIdx ? "text-fg" : "text-fg-2")}>{t.name}</span>
              <span className="tnum text-caption text-fg-2">{formatPoints(t.min)}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Perks rail */}
      <ul ref={railRef} className="-mx-5 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-1 no-scrollbar" aria-label="Tier perks">
        {TIERS.map((t, i) => {
          const state = i < currentIdx ? "unlocked" : i === currentIdx ? "current" : i === currentIdx + 1 ? "next" : "locked";
          return (
            <li
              key={t.id}
              className={cn(
                "flex w-60 shrink-0 snap-start flex-col rounded-md border p-4",
                state === "current" ? "border-mark/40 bg-accent-soft" : "border-hairline bg-surface",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-title-2 text-fg">{t.name}</p>
                {state === "current" && <StatusChip tone="accent">You're here</StatusChip>}
                {state === "next" && <StatusChip tone="neutral" dot={false}>{formatPoints(t.min - statusPoints)} to go</StatusChip>}
                {state === "unlocked" && <StatusChip tone="success">Unlocked</StatusChip>}
                {state === "locked" && (
                  <span className="flex items-center gap-1 text-caption text-fg-2">
                    <Lock size={16} strokeWidth={1.75} aria-hidden /> {formatPoints(t.min)}
                  </span>
                )}
              </div>
              <ul className="mt-3 space-y-2">
                {t.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2 text-body text-fg">
                    <Check
                      size={16}
                      strokeWidth={2}
                      aria-hidden
                      className={cn("mt-0.75 shrink-0", state === "locked" || state === "next" ? "text-fg-3" : "text-mark")}
                    />
                    <span className={cn(state === "locked" || state === "next" ? "text-fg-2" : "text-fg")}>{perk}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
