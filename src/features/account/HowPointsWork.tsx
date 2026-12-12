/* "How points work": a disclosure, collapsed by default. Numbers come from data. */
import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, CircleHelp } from "lucide-react";
import { POINT_VALUE_INR, POINTS_STEP, RATING_BONUS_POINTS, TIERS } from "@/data/rewards";
import { cn } from "@/lib/cn";
import { formatINR, formatPoints } from "@/lib/format";
import { standard } from "@/lib/motion";

export function HowPointsWork() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const stepValue = formatINR(POINTS_STEP * POINT_VALUE_INR);
  const rows: [string, string][] = [
    ["Earn", "1 point for every ₹15 on interval orders, at least 20 per order. Points land when you collect."],
    ["Bonus", `Rate an order and get ${RATING_BONUS_POINTS} points. Birthdays come with a treat.`],
    ["Spend", `Use ${POINTS_STEP} points for ${stepValue} off at checkout, or redeem a reward above.`],
    [
      "Tiers",
      `Your tier follows points earned, not spent: ${TIERS.slice(1)
        .map((t) => `${t.name} at ${formatPoints(t.min)}`)
        .join(", ")}.`,
    ],
    ["Expiry", "Vouchers last 30 to 90 days. Points don't expire while you visit once a year."],
  ];
  return (
    <section className="overflow-hidden rounded-md border border-hairline bg-surface">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-14 w-full items-center gap-3 px-4 text-left active:bg-tonal"
        >
          <CircleHelp size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-2" />
          <span className="flex-1 text-headline text-fg">How points work</span>
          <ChevronDown
            size={20}
            strokeWidth={1.75}
            aria-hidden
            className={cn("shrink-0 text-fg-2 transition-transform duration-(--dur-quick)", open && "rotate-180")}
          />
        </button>
      </h2>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={standard}
          >
            <dl className="space-y-3 border-t border-hairline px-4 py-4">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[4.5rem_1fr] gap-3">
                  <dt className="text-label text-fg">{k}</dt>
                  <dd className="text-body text-fg-2">{v}</dd>
                </div>
              ))}
            </dl>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
