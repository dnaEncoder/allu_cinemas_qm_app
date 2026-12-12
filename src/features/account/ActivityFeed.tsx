/* Points activity, generated from store events (earned, redeemed, bonus, refund), grouped by month. */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Gift, Popcorn, Sparkles, Star, Undo2, type LucideIcon } from "lucide-react";
import type { LoyaltyActivity } from "@/types";
import { useAppStore } from "@/store";
import { useNow, useSimulatedLoading } from "@/store/hooks";
import { cn } from "@/lib/cn";
import { formatDay, formatPoints } from "@/lib/format";
import { standard } from "@/lib/motion";
import { Button } from "@/components/ui/Button";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { groupByMonth } from "./account-utils";

const PREVIEW = 5;

function iconFor(a: LoyaltyActivity): LucideIcon {
  if (a.kind === "redeemed") return Gift;
  if (a.kind === "refund") return Undo2;
  if (a.kind === "bonus") return /rating/i.test(a.label) ? Star : Sparkles;
  return Popcorn;
}

export function ActivityFeed() {
  const now = useNow(60_000);
  const activity = useAppStore((s) => s.loyaltyActivity);
  const loading = useSimulatedLoading(500);
  const [all, setAll] = useState(false);

  const sorted = [...activity].sort((a, b) => b.at - a.at);
  const visible = all ? sorted : sorted.slice(0, PREVIEW);
  const months = groupByMonth(visible, now);

  return (
    <section aria-labelledby="activity-heading">
      <SectionHeader id="activity-heading" title="Activity" />
      {loading ? (
        <SkeletonGroup label="Loading activity" className="space-y-3 rounded-md border border-hairline bg-surface p-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton shape="circle" className="size-9" />
              <div className="flex-1 space-y-2">
                <Skeleton shape="line" className="w-3/5" />
                <Skeleton shape="line" className="h-2.5 w-1/4" />
              </div>
              <Skeleton shape="line" className="w-10" />
            </div>
          ))}
        </SkeletonGroup>
      ) : sorted.length === 0 ? (
        <p className="rounded-md border border-dashed border-hairline px-4 py-4 text-body text-fg-2">
          Your first interval order earns points. They'll show up here.
        </p>
      ) : (
        <div className="space-y-5">
          {months.map((m) => (
            <div key={m.key}>
              <h3 className="mb-2 px-1 text-overline text-fg-2">{m.label}</h3>
              <ul className="divide-y divide-hairline overflow-hidden rounded-md border border-hairline bg-surface">
                <AnimatePresence initial={false}>
                  {m.items.map((a) => {
                    const Icon = iconFor(a);
                    const positive = a.points > 0;
                    return (
                      <motion.li
                        key={a.id}
                        layout="position"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        transition={standard}
                        className="flex min-h-14 items-center gap-3 px-4 py-3"
                      >
                        <span
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-full",
                            positive ? "bg-accent-soft text-mark" : "bg-tonal text-fg-2",
                          )}
                        >
                          <Icon size={16} strokeWidth={1.75} aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-body text-fg">{a.label}</p>
                          <p className="text-caption text-fg-2">{formatDay(a.at, now)}</p>
                        </div>
                        <span className={cn("price tnum text-body", positive ? "text-success" : "text-fg-2")}>
                          {positive ? "+" : "−"}
                          {formatPoints(Math.abs(a.points))}
                        </span>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            </div>
          ))}
          {sorted.length > PREVIEW && (
            <Button variant="text" size="md" onClick={() => setAll((v) => !v)} aria-expanded={all}>
              {all ? "Show less" : `Show all ${sorted.length}`}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
