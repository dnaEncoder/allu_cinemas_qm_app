/* Rewards catalogue with confirm → redeem → success, in a local sheet. */
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import type { RewardDef, Voucher } from "@/types";
import { REWARDS } from "@/data/rewards";
import { useAppStore } from "@/store";
import { fakeFetch } from "@/lib/fakeFetch";
import { formatPoints } from "@/lib/format";
import { celebrate, standard } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { shortDate } from "./account-utils";
import { useVoucherAtCheckout } from "./useVoucherAtCheckout";
import { REWARD_ICONS } from "./reward-icons";

export function RewardsCatalogue({ points }: { points: number }) {
  const [selected, setSelected] = useState<RewardDef | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="redeem-heading">
      <SectionHeader id="redeem-heading" title="Redeem points" subtitle={`You have ${formatPoints(points)} to spend`} />
      <ul className="space-y-3">
        {REWARDS.map((r) => (
          <RewardRow
            key={r.id}
            reward={r}
            points={points}
            onRedeem={() => {
              setSelected(r);
              setOpen(true);
            }}
          />
        ))}
      </ul>
      <RedeemSheet reward={selected} open={open} onOpenChange={setOpen} />
    </section>
  );
}

function RewardRow({ reward, points, onRedeem }: { reward: RewardDef; points: number; onRedeem: () => void }) {
  const Icon = REWARD_ICONS[reward.icon];
  const short = reward.points - points;
  const affordable = short <= 0;
  return (
    <li className="flex gap-3 rounded-md border border-hairline bg-surface p-4">
      <span
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-sm",
          affordable ? "bg-accent-soft text-mark" : "bg-surface-muted text-fg-3",
        )}
      >
        <Icon size={24} strokeWidth={1.75} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-card-title text-fg">{reward.name}</p>
        <p className="mt-0.5 text-caption text-fg-2">{reward.description}</p>
        <div className="mt-2 flex min-h-9 items-center gap-3">
          <span className="price tnum text-label text-fg">{formatPoints(reward.points)} pts</span>
          {!affordable && (
            <>
              <span
                className="h-1 flex-1 overflow-hidden rounded-full bg-tonal-strong"
                role="progressbar"
                aria-label={`${reward.name}: ${formatPoints(points)} of ${formatPoints(reward.points)} points`}
                aria-valuemin={0}
                aria-valuemax={reward.points}
                aria-valuenow={points}
              >
                <span className="block h-full rounded-full bg-mark" style={{ width: `${Math.max(4, (points / reward.points) * 100)}%` }} />
              </span>
              <span className="shrink-0 text-caption text-fg-2">{formatPoints(short)} more points</span>
            </>
          )}
          {affordable && (
            <Button size="sm" variant="tonal" className="ml-auto" onClick={onRedeem} aria-label={`Redeem ${reward.name} for ${reward.points} points`}>
              Redeem
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

type Phase = { step: "confirm" } | { step: "working" } | { step: "done"; voucher: Voucher } | { step: "error"; reason: string };

function RedeemSheet({ reward, open, onOpenChange }: { reward: RewardDef | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const points = useAppStore((s) => s.points);
  const redeemReward = useAppStore((s) => s.redeemReward);
  const applyAtCheckout = useVoucherAtCheckout();
  const [phase, setPhase] = useState<Phase>({ step: "confirm" });
  const [lastKey, setLastKey] = useState<string | null>(null);

  // Reset to the confirm step each time a reward is opened (adjust state during render).
  const key = open && reward ? reward.id : null;
  if (key !== lastKey) {
    setLastKey(key);
    if (key) setPhase({ step: "confirm" });
  }

  if (!reward) return null;
  const Icon = REWARD_ICONS[reward.icon];
  const isPerk = reward.benefit.kind === "perk";

  async function confirm() {
    if (!reward) return;
    setPhase({ step: "working" });
    await fakeFetch(700);
    const res = redeemReward(reward.id);
    setPhase(res.ok ? { step: "done", voucher: res.voucher } : { step: "error", reason: res.reason });
  }

  const done = phase.step === "done";
  const footer = done ? (
    <div className="flex flex-col gap-2">
      {isPerk ? (
        <Button fullWidth onClick={() => onOpenChange(false)}>
          Done
        </Button>
      ) : (
        <>
          <Button fullWidth onClick={() => applyAtCheckout(phase.voucher.id)}>
            Use at checkout
          </Button>
          <Button fullWidth variant="text" chevron={false} onClick={() => onOpenChange(false)}>
            Keep it for later
          </Button>
        </>
      )}
    </div>
  ) : (
    <Button fullWidth loading={phase.step === "working"} onClick={confirm} disabled={points < reward.points}>
      Redeem for {formatPoints(reward.points)} points
    </Button>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={done ? "It's yours" : reward.name}
      description={done ? undefined : reward.description}
      footer={footer}
    >
      {done ? <RedeemSuccess voucher={phase.voucher} isPerk={isPerk} /> : (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-md bg-surface-muted p-4">
            <span className="flex size-12 items-center justify-center rounded-sm bg-accent-soft text-mark">
              <Icon size={24} strokeWidth={1.75} aria-hidden />
            </span>
            <dl className="grid flex-1 grid-cols-2 gap-y-1 text-body">
              <dt className="text-fg-2">Cost</dt>
              <dd className="price tnum text-right text-fg">{formatPoints(reward.points)} pts</dd>
              <dt className="text-fg-2">Balance after</dt>
              <dd className="price tnum text-right text-fg">{formatPoints(Math.max(0, points - reward.points))} pts</dd>
            </dl>
          </div>
          <p className="text-caption text-fg-2">
            Valid for {reward.validDays} days. {isPerk ? "Show the code at the box office." : "It appears in Offers when you check out."} Your tier
            isn't affected.
          </p>
          {phase.step === "error" && (
            <p role="alert" className="rounded-sm bg-danger-soft px-3 py-2 text-label text-danger">
              {phase.reason}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

function RedeemSuccess({ voucher, isPerk }: { voucher: Voucher; isPerk: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col items-center pb-2 text-center" aria-live="polite">
      <motion.span
        initial={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={celebrate}
        className="flex size-16 items-center justify-center rounded-full bg-accent text-on-accent"
      >
        <Check size={32} strokeWidth={2.5} aria-hidden />
      </motion.span>
      <p className="mt-4 text-headline text-fg">{voucher.title}</p>
      <p className="mt-1 text-body text-fg-2">
        {isPerk ? "Show this code at the box office." : "Saved to your vouchers. We'll offer it at checkout."}
      </p>
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...standard, delay: 0.2 }}
        className="mt-5 w-full rounded-md border-[1.5px] border-dashed border-mark/50 bg-accent-soft px-4 py-3"
      >
        <p className="text-overline text-fg-2">Voucher code</p>
        <p className="tnum text-title-3 tracking-widest text-fg">{voucher.code}</p>
        <p className="mt-0.5 text-caption text-fg-2">Valid until {shortDate(voucher.expiresAt)}</p>
      </motion.div>
    </div>
  );
}
