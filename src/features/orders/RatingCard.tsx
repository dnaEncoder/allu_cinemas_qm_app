import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Star } from "lucide-react";
import type { Order } from "@/types";
import { quick, standard } from "@/lib/motion";
import { RATING_BONUS_POINTS } from "@/data/rewards";
import { useAppStore } from "@/store";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";

const GOOD_TAGS = ["Hot & fresh", "Quick", "Great value", "Friendly staff", "Easy pickup"];
const BAD_TAGS = ["Missing item", "Cold", "Took too long", "Wrong order", "Too pricey"];
const STAR_WORDS = ["", "Poor", "Not great", "Okay", "Good", "Loved it"];

function Stars({ value, onChange, readOnly }: { value: number; onChange?: (n: number) => void; readOnly?: boolean }) {
  if (readOnly) {
    return (
      <span className="flex gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            size={16}
            strokeWidth={1.75}
            aria-hidden
            className={n <= value ? "fill-current text-mark" : "text-fg-3"}
          />
        ))}
      </span>
    );
  }
  return (
    <div role="radiogroup" aria-label="Rating" className="-mx-1.5 flex">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= value;
        return (
          <motion.button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} ${n === 1 ? "star" : "stars"}, ${STAR_WORDS[n]}`}
            onClick={() => onChange?.(n)}
            whileTap={{ scale: 0.86 }}
            transition={quick}
            className="flex size-11 items-center justify-center rounded-full active:bg-tonal"
          >
            <motion.span
              key={on ? "on" : "off"}
              initial={on ? { scale: 0.6 } : false}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 18, delay: on ? (n - 1) * 0.03 : 0 }}
              className="flex"
            >
              <Star size={28} strokeWidth={1.5} aria-hidden className={on ? "fill-current text-mark" : "text-fg-3"} />
            </motion.span>
          </motion.button>
        );
      })}
    </div>
  );
}

/** "How was it?" — 5 stars + quick tags. The first rating earns bonus points. */
export function RatingCard({ order }: { order: Order }) {
  const rateOrder = useAppStore((s) => s.rateOrder);
  const showToast = useAppStore((s) => s.showToast);
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (order.rating) {
    return (
      <Card padding="md" className="flex items-start gap-3">
        <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
          <CircleCheck size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-headline text-fg">Thanks for rating</p>
          <div className="mt-1">
            <Stars value={order.rating.stars} readOnly />
          </div>
          <p className="mt-1 text-caption text-fg-2">
            {order.rating.tags.length > 0 ? order.rating.tags.join(" · ") : "The kitchen team reads every one."}
          </p>
        </div>
      </Card>
    );
  }

  const pool = stars >= 4 ? GOOD_TAGS : BAD_TAGS;
  const toggle = (t: string) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const pick = (n: number) => {
    // Switching between happy and unhappy clears tags from the other set.
    if (n >= 4 !== stars >= 4) setTags([]);
    setStars(n);
  };
  const submit = () => {
    setBusy(true);
    window.setTimeout(() => {
      rateOrder(order.id, stars, tags);
      showToast({ message: `Thanks! +${RATING_BONUS_POINTS} bonus points`, tone: "success" });
    }, 500);
  };

  return (
    <Card padding="md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-headline text-fg">How was your order?</h2>
          <p className="mt-0.5 text-caption text-fg-2">Rate it and get +{RATING_BONUS_POINTS} bonus points</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Stars value={stars} onChange={pick} />
        <AnimatePresence mode="wait" initial={false}>
          {stars > 0 && (
            <motion.span
              key={stars}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={quick}
              className="text-label text-fg-2"
            >
              {STAR_WORDS[stars]}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {stars > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={standard}
            className="overflow-hidden"
          >
            <p className="mt-3 text-caption text-fg-2">{stars >= 4 ? "What did you like?" : "What went wrong?"}</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Quick tags">
              {pool.map((t) => (
                <Chip key={t} variant="filter" selected={tags.includes(t)} onClick={() => toggle(t)}>
                  {t}
                </Chip>
              ))}
            </div>
            <Button variant="primary" size="md" fullWidth className="mt-4" loading={busy} onClick={submit}>
              Submit rating
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
