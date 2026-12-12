import { Check, Timer } from "lucide-react";
import type { SessionTimeline } from "@/store/selectors";
import { FEATURED_PRODUCT_ID, getProduct } from "@/data/products";
import { PROMO_CODE } from "@/data/session";
import { formatINR } from "@/lib/format";
import { useAppStore } from "@/store";
import { useCartCount, useResolvedTheme } from "@/store/hooks";
import { Card } from "@/components/ui/Card";
import { Countdown } from "@/components/ui/Countdown";
import { ProductImage } from "@/components/ui/ProductImage";
import { Button } from "@/components/ui/Button";

/** Interval deal with its own countdown (runs until the interval ends). */
export function IntervalDealCard({ timeline: t }: { timeline: SessionTimeline }) {
  const product = getProduct(FEATURED_PRODUCT_ID);
  const openSheet = useAppStore((s) => s.openSheet);
  const promo = useAppStore((s) => s.promoCode);
  const applyPromo = useAppStore((s) => s.applyPromo);
  const showToast = useAppStore((s) => s.showToast);
  const cartCount = useCartCount();
  // Gold-soft reads as warm cream in Lobby but turns muddy on navy, so Auditorium uses the plain surface.
  const tone = useResolvedTheme() === "auditorium" ? "surface" : "accent";
  if (!product) return null;
  const applied = promo === PROMO_CODE;

  const apply = () => {
    const r = applyPromo(PROMO_CODE);
    showToast({ message: r.message, tone: r.ok ? "success" : "error" });
  };

  return (
    <Card tone={tone} padding="none" className="overflow-hidden">
      <div className="flex gap-3 p-3">
        <ProductImage item={product} radius="xs" size={88} />
        <div className="flex min-w-0 flex-1 flex-col py-0.5">
          <p className="flex flex-wrap items-center gap-x-1.5 text-overline text-fg-2">
            <Timer size={14} strokeWidth={2} className="text-mark" aria-hidden />
            <span>Interval deal</span>
            <span className="whitespace-nowrap">
              · ends in <Countdown to={t.intervalEnd} label="until the deal ends" className="text-fg" />
            </span>
          </p>
          <h3 className="mt-1 text-card-title text-fg">{product.name}</h3>
          <p className="mt-0.5 line-clamp-2 text-caption text-fg-2">
            {product.caption} · <span className="price text-fg">{formatINR(product.basePrice)}</span>
          </p>
          <div className="mt-auto flex items-center gap-2 pt-2">
            <Button size="sm" variant="primary" onClick={() => openSheet({ type: "product", productId: product.id })}>
              Get the combo
            </Button>
          </div>
        </div>
      </div>
      <div className="flex min-h-11 items-center justify-between gap-3 border-t border-hairline px-4 py-1.5">
        <p className="text-caption text-fg-2">
          Plus 10% off anything with <span className="text-label tracking-wider text-fg">{PROMO_CODE}</span>
        </p>
        {applied ? (
          <span className="inline-flex items-center gap-1 text-label text-fg">
            <Check size={16} strokeWidth={2.25} className="text-mark" aria-hidden />
            Applied
          </span>
        ) : cartCount > 0 ? (
          <Button variant="text" size="sm" chevron={false} onClick={apply} aria-label={`Apply code ${PROMO_CODE}`}>
            Apply
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
