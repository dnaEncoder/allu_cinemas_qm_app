/* "Your vouchers": active (status + expiry, Use at checkout) and used/expired. */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, TicketPercent } from "lucide-react";
import type { Voucher } from "@/types";
import { getReward } from "@/data/rewards";
import { useAppStore } from "@/store";
import { useNow } from "@/store/hooks";
import { cn } from "@/lib/cn";
import { standard } from "@/lib/motion";
import { Button } from "@/components/ui/Button";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { daysUntil, shortDate } from "./account-utils";
import { REWARD_ICONS } from "./reward-icons";
import { useVoucherAtCheckout } from "./useVoucherAtCheckout";

export function VoucherWallet() {
  const now = useNow(30_000);
  const vouchers = useAppStore((s) => s.vouchers);
  const appliedId = useAppStore((s) => s.appliedVoucherId);
  const applyAtCheckout = useVoucherAtCheckout();
  const [showPast, setShowPast] = useState(false);

  const active = vouchers.filter((v) => !v.usedAt && now <= v.expiresAt);
  const past = vouchers.filter((v) => v.usedAt || now > v.expiresAt);

  return (
    <section aria-labelledby="vouchers-heading">
      <SectionHeader
        id="vouchers-heading"
        title="Your vouchers"
        subtitle={active.length ? `${active.length} ready to use` : undefined}
      />
      {active.length === 0 ? (
        <div className="flex items-center gap-3 rounded-md border border-dashed border-hairline px-4 py-4">
          <TicketPercent size={24} strokeWidth={1.75} aria-hidden className="shrink-0 text-mark" />
          <p className="text-body text-fg-2">Redeem a reward above and it waits here until checkout.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {active.map((v) => (
              <motion.li key={v.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={standard}>
                <ActiveVoucher voucher={v} now={now} applied={appliedId === v.id} onUse={() => applyAtCheckout(v.id)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {past.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowPast((s) => !s)}
            aria-expanded={showPast}
            className="-mx-2 flex h-11 items-center gap-1 rounded-sm px-2 text-label text-fg active:bg-tonal"
          >
            Used & expired ({past.length})
            <ChevronDown size={16} strokeWidth={2} aria-hidden className={cn("transition-transform duration-(--dur-quick)", showPast && "rotate-180")} />
          </button>
          <AnimatePresence initial={false}>
            {showPast && (
              <motion.ul
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={standard}
                className="divide-y divide-hairline overflow-hidden rounded-md border border-hairline bg-surface"
              >
                {past.map((v) => (
                  <li key={v.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-body text-fg-2 line-through decoration-fg-3/60">{v.title}</p>
                      <p className="text-caption text-fg-2">
                        {v.usedAt ? `Used ${shortDate(v.usedAt)}${v.usedOrderId ? ` · ${v.usedOrderId}` : ""}` : `Expired ${shortDate(v.expiresAt)}`}
                      </p>
                    </div>
                    <StatusChip tone="neutral">{v.usedAt ? "Used" : "Expired"}</StatusChip>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}

function ActiveVoucher({ voucher, now, applied, onUse }: { voucher: Voucher; now: number; applied: boolean; onUse: () => void }) {
  const reward = getReward(voucher.rewardId);
  const Icon = reward ? REWARD_ICONS[reward.icon] : TicketPercent;
  const days = daysUntil(voucher.expiresAt, now);
  const isPerk = voucher.benefit.kind === "perk";
  const soon = days <= 7;
  return (
    <div className="flex overflow-hidden rounded-md border border-hairline bg-surface">
      {/* stub */}
      <div className="relative flex w-16 shrink-0 items-center justify-center border-r border-dashed border-hairline bg-accent-soft text-mark">
        <Icon size={24} strokeWidth={1.75} aria-hidden />
      </div>
      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-card-title text-fg">{voucher.title}</p>
          {applied ? (
            <StatusChip tone="primary">In your cart</StatusChip>
          ) : soon ? (
            <StatusChip tone="warning">{days <= 1 ? "Expires today" : `${days} days left`}</StatusChip>
          ) : (
            <StatusChip tone="success">Active</StatusChip>
          )}
        </div>
        <p className="mt-1 text-caption text-fg-2">
          <span className="tnum font-semibold text-fg">{voucher.code}</span> · Valid until {shortDate(voucher.expiresAt)}
        </p>
        <div className="mt-3">
          {isPerk ? (
            <p className="text-caption text-fg-2">Show this code at the box office</p>
          ) : (
            <Button size="sm" variant="outline" onClick={onUse} chevron>
              {applied ? "Go to checkout" : "Use at checkout"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
