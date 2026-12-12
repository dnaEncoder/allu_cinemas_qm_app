import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import type { CartTotals } from "@/types";
import { SEAT_DELIVERY_FEE, TAX_RATE } from "@/data/session";
import { pointsForOrder } from "@/data/rewards";
import { cn } from "@/lib/cn";
import { formatINR, formatPoints } from "@/lib/format";
import { pointsForDiscount } from "@/store/selectors";
import { AnimatedPrice } from "@/components/ui/NumberRoll";
import { Card } from "@/components/ui/Card";

function Row({ label, value, tone, sub }: { label: ReactNode; value: ReactNode; tone?: "success"; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className={cn("text-body", tone === "success" ? "text-success" : "text-fg-2")}>
        {label}
        {sub && <span className="block text-caption text-fg-2">{sub}</span>}
      </dt>
      <dd className={cn("price text-body", tone === "success" ? "text-success" : "text-fg")}>{value}</dd>
    </div>
  );
}

export interface BillDetailsProps {
  totals: CartTotals;
  seatDelivery: boolean;
  voucherTitle?: string;
  promoCode?: string | null;
}

/** Itemised bill: tabular figures, discounts in success, total emphasised. */
export function BillDetails({ totals: t, seatDelivery, voucherTitle, promoCode }: BillDetailsProps) {
  const earn = pointsForOrder(t.total);
  return (
    <section aria-labelledby="bill-heading">
      <h2 id="bill-heading" className="mb-3 text-title-3 text-fg">
        Bill details
      </h2>
      <Card padding="none">
        <dl className="px-4 pb-2 pt-2.5">
          <Row label={`Item total · ${t.itemCount} ${t.itemCount === 1 ? "item" : "items"}`} value={formatINR(t.subtotal)} />
          <Row label={`GST (${Math.round(TAX_RATE * 100)}%)`} value={formatINR(t.tax)} />
          {seatDelivery && (
            <Row
              label="Seat delivery"
              value={
                t.deliveryFee > 0 ? (
                  formatINR(t.deliveryFee)
                ) : (
                  <span className="inline-flex items-baseline gap-1.5">
                    <s className="text-fg-3">{formatINR(SEAT_DELIVERY_FEE)}</s>
                    <span className="text-success">Free</span>
                  </span>
                )
              }
            />
          )}
          {t.voucherDiscount > 0 && <Row tone="success" label={`Voucher${voucherTitle ? ` · ${voucherTitle}` : ""}`} value={formatINR(-t.voucherDiscount)} />}
          {t.promoDiscount > 0 && <Row tone="success" label={`Promo${promoCode ? ` · ${promoCode}` : ""}`} value={formatINR(-t.promoDiscount)} />}
          {t.pointsDiscount > 0 && (
            <Row tone="success" label={`Points · ${formatPoints(pointsForDiscount(t.pointsDiscount))} pts`} value={formatINR(-t.pointsDiscount)} />
          )}
        </dl>
        <div className="mx-4 flex items-baseline justify-between border-t border-hairline py-3.5">
          <span className="text-headline text-fg">To pay</span>
          <AnimatedPrice amount={t.total} className="price text-title-3 text-fg" />
        </div>
        {t.discount > 0 && (
          <p className="rounded-b-md bg-success-soft px-4 py-2.5 text-label text-success">
            You're saving <span className="price">{formatINR(t.discount)}</span> on this order
          </p>
        )}
      </Card>
      <p className="mt-3 px-1 text-caption text-fg-2">
        <Sparkles size={16} strokeWidth={1.75} aria-hidden className="mr-1.5 inline-block -translate-y-px align-middle text-mark" />
        You'll earn <span className="tnum font-semibold text-fg">{formatPoints(earn)} points</span> when you collect this order
      </p>
    </section>
  );
}
