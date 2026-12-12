import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Gift, Minus, Plus, Sparkles, Ticket } from "lucide-react";
import type { SheetComponentProps } from "./types";
import { POINTS_STEP, POINT_VALUE_INR } from "@/data/rewards";
import { cn } from "@/lib/cn";
import { formatINR, formatPoints } from "@/lib/format";
import { emphasis, quick } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useCartTotals, useNow } from "@/store/hooks";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Switch";
import { TextField } from "@/components/ui/TextField";
import {
  applyOffer,
  isAutoApplied,
  promoOptions,
  removeOffer,
  rewardOptions,
  voucherOptions,
  type OfferOption,
} from "@/features/checkout/offers";

export function OffersSheet(props: SheetComponentProps<"offers">) {
  // Fresh local state (and the best-offer check) on every open.
  const [opens, setOpens] = useState(0);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setOpens((n) => n + 1);
  }
  return <OffersBody key={opens} {...props} />;
}

function OffersBody({ open, onOpenChange, close }: SheetComponentProps<"offers">) {
  const now = useNow(30_000);
  const lines = useAppStore((s) => s.cartLines);
  const vouchers = useAppStore((s) => s.vouchers);
  const points = useAppStore((s) => s.points);
  const voucherId = useAppStore((s) => s.appliedVoucherId);
  const promoCode = useAppStore((s) => s.promoCode);
  const pointsToRedeem = useAppStore((s) => s.pointsToRedeem);
  const setPointsToRedeem = useAppStore((s) => s.setPointsToRedeem);
  const redeemReward = useAppStore((s) => s.redeemReward);
  const showToast = useAppStore((s) => s.showToast);
  const totals = useCartTotals();

  // Best offer is applied by the cart when it opens this sheet; say so until the user changes it.
  const autoDiscount = voucherId ? totals.voucherDiscount : totals.promoDiscount;
  const hint = isAutoApplied(voucherId, promoCode) && autoDiscount > 0 ? `Best offer applied · you save ${formatINR(autoDiscount)}` : null;

  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();
  const [checking, setChecking] = useState(false);

  const yourVouchers = voucherOptions(vouchers, lines, now);
  const promos = promoOptions(lines);
  const rewards = rewardOptions(points, lines, now).filter((r) => r.applies || r.affordable);
  const isApplied = (o: OfferOption) => (o.ref.kind === "voucher" ? voucherId === o.ref.id : promoCode === o.ref.code);

  const apply = (o: OfferOption) => {
    const r = applyOffer(o.ref);
    showToast({ message: r.message, tone: r.ok ? "success" : "error" });
  };
  const remove = () => removeOffer();

  const submitCode = async () => {
    if (!code.trim()) return setCodeError("Enter a promo code");
    setChecking(true);
    setCodeError(undefined);
    await new Promise((r) => setTimeout(r, 450));
    setChecking(false);
    const r = applyOffer({ kind: "promo", code });
    if (!r.ok) return setCodeError(r.message);
    setCode("");
    showToast({ message: r.message, tone: "success" });
  };

  const redeem = (rewardId: string) => {
    const r = redeemReward(rewardId);
    if (!r.ok) return showToast({ message: r.reason, tone: "error" });
    const a = applyOffer({ kind: "voucher", id: r.voucher.id });
    showToast({
      message: a.ok ? `${r.voucher.title} redeemed and applied` : `${r.voucher.title} saved to your vouchers`,
      tone: "success",
    });
  };

  // Points: redeem in steps of 100, up to the balance and what the bill still needs.
  const remainingBeforePoints = totals.total + totals.pointsDiscount;
  const maxUsefulPoints = Math.min(
    Math.floor(points / POINTS_STEP) * POINTS_STEP,
    Math.ceil(remainingBeforePoints / POINT_VALUE_INR / POINTS_STEP) * POINTS_STEP,
  );
  const usingPoints = pointsToRedeem > 0;
  const togglePoints = (on: boolean) => setPointsToRedeem(on ? Math.min(400, maxUsefulPoints) : 0);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Offers & rewards"
      description="One offer per order. Points can be added on top."
      size="full"
      footer={
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1" aria-live="polite">
            {totals.discount > 0 ? (
              <>
                <p className="text-caption text-fg-2">You save</p>
                <p className="price text-headline text-success">{formatINR(totals.discount)}</p>
              </>
            ) : (
              <p className="text-caption text-fg-2">No offer applied yet</p>
            )}
          </div>
          <Button variant="primary" size="md" onClick={close} className="min-w-32">
            Done
          </Button>
        </div>
      }
    >
      <div className="space-y-7">
        <AnimatePresence initial={false}>
          {hint && (
            <motion.p
              role="status"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
              transition={emphasis}
              className="flex items-center gap-2 rounded-sm bg-success-soft px-3.5 py-3 text-label text-success"
            >
              <Sparkles size={16} strokeWidth={1.75} aria-hidden />
              {hint}
            </motion.p>
          )}
        </AnimatePresence>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCode();
          }}
        >
          <TextField
            label="Have a promo code?"
            placeholder="Enter code"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            value={code}
            error={codeError}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (codeError) setCodeError(undefined);
            }}
            className="[&_input]:tracking-wide"
            trailing={
              <Button type="submit" variant="text" size="sm" chevron={false} loading={checking} disabled={!code.trim()} className="mx-0!">
                Apply
              </Button>
            }
          />
        </form>

        {yourVouchers.length > 0 && (
          <OfferSection title="Your vouchers">
            {yourVouchers.map((o) => (
              <OfferRow key={o.code} option={o} applied={isApplied(o)} onApply={() => apply(o)} onRemove={remove} icon={Ticket} />
            ))}
          </OfferSection>
        )}

        <OfferSection title="Offers for you">
          {promos.map((o) => (
            <OfferRow key={o.code} option={o} applied={isApplied(o)} onApply={() => apply(o)} onRemove={remove} />
          ))}
        </OfferSection>

        <OfferSection title={`Allu Rewards · ${formatPoints(points)} points`}>
          <div className={cn("flex items-center gap-3 p-4", usingPoints && "border-b-0!")}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-mark">
              <Sparkles size={20} strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-body font-medium text-fg">Pay with points</p>
              <p className="text-caption text-fg-2">
                {maxUsefulPoints >= POINTS_STEP ? `100 points = ${formatINR(POINTS_STEP * POINT_VALUE_INR)} off` : `You need ${POINTS_STEP} points to start`}
              </p>
            </div>
            <Switch checked={usingPoints} onChange={togglePoints} label="Pay with points" disabled={maxUsefulPoints < POINTS_STEP} />
          </div>
          <AnimatePresence initial={false}>
            {usingPoints && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={quick}
                className="overflow-hidden"
              >
                <div className="-mt-1 flex items-center justify-between gap-3 px-4 pb-4 pl-17">
                  <div aria-live="polite">
                    <p className="price text-headline text-fg">{formatPoints(pointsToRedeem)} pts</p>
                    <p className="price text-caption text-success">{formatINR(-totals.pointsDiscount)}</p>
                  </div>
                  <div role="group" aria-label="Points to use" className="inline-flex h-11 items-center rounded-full bg-tonal">
                    <PointsStep label="Use 100 fewer points" onClick={() => setPointsToRedeem(pointsToRedeem - POINTS_STEP)} disabled={pointsToRedeem <= POINTS_STEP} icon={Minus} />
                    <PointsStep label="Use 100 more points" onClick={() => setPointsToRedeem(pointsToRedeem + POINTS_STEP)} disabled={pointsToRedeem >= maxUsefulPoints} icon={Plus} />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {rewards.map(({ reward, affordable, applies, discount, reason }) => (
            <div key={reward.id} className="flex gap-3 p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal text-fg">
                <Gift size={20} strokeWidth={1.75} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-body font-medium text-fg">{reward.name}</p>
                  <p className="shrink-0 text-caption text-fg-2 tnum">{formatPoints(reward.points)} pts</p>
                </div>
                <p className="text-caption text-fg-2">
                  {!affordable
                    ? `${formatPoints(reward.points - points)} more points needed`
                    : applies
                      ? `Saves ${formatINR(discount)} on this order`
                      : reason}
                </p>
                {affordable && applies && (
                  <Button size="sm" variant="tonal" className="mt-2.5" onClick={() => redeem(reward.id)}>
                    Redeem & apply
                  </Button>
                )}
              </div>
            </div>
          ))}
        </OfferSection>
      </div>
    </Sheet>
  );
}

function PointsStep({ label, onClick, disabled, icon: Icon }: { label: string; onClick: () => void; disabled: boolean; icon: typeof Plus }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 items-center justify-center rounded-full text-on-tonal transition-transform duration-(--dur-instant) active:scale-90 disabled:opacity-40"
    >
      <Icon size={18} strokeWidth={2} aria-hidden />
    </button>
  );
}

function OfferSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 px-1 text-overline text-fg-2">{title}</h3>
      <div className="divide-y divide-hairline overflow-hidden rounded-md border border-hairline bg-surface">{children}</div>
    </section>
  );
}

function OfferRow({
  option: o,
  applied,
  onApply,
  onRemove,
  icon: Icon,
}: {
  option: OfferOption;
  applied: boolean;
  onApply: () => void;
  onRemove: () => void;
  icon?: typeof Ticket;
}) {
  return (
    <div className={cn("flex items-center gap-3 p-4 transition-colors duration-(--dur-quick)", applied && "bg-success-soft")}>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          applied ? "bg-success text-surface" : "bg-tonal text-fg",
        )}
      >
        {applied ? <Check size={20} strokeWidth={2} aria-hidden /> : Icon ? <Icon size={20} strokeWidth={1.75} aria-hidden /> : <span className="text-caption font-bold">%</span>}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-body font-medium text-fg">
          {o.title}
          <span className="rounded-xs border border-dashed border-fg-3/60 px-1.5 text-caption tracking-wide text-fg-2">{o.code}</span>
        </p>
        <p className={cn("text-caption", applied ? "text-success" : "text-fg-2")}>
          {applied ? `Applied · you save ${formatINR(o.discount)}` : o.ok ? `${o.terms} · saves ${formatINR(o.discount)}` : o.reason}
        </p>
      </div>
      {applied ? (
        <Button size="sm" variant="text" chevron={false} onClick={onRemove} aria-label={`Remove ${o.code}`}>
          Remove
        </Button>
      ) : (
        <Button size="sm" variant="tonal" disabled={!o.ok} onClick={onApply} aria-label={`Apply ${o.code}`}>
          Apply
        </Button>
      )}
    </div>
  );
}
