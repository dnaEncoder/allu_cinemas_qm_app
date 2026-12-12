import { Check, Clock, Plus } from "lucide-react";
import type { Product } from "@/types";
import { cn } from "@/lib/cn";
import { formatClock, formatINR } from "@/lib/format";
import { useAppStore } from "@/store";
import { useNow, useProductCartQuantity, useSessionTimeline } from "@/store/hooks";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ProductImage } from "@/components/ui/ProductImage";
import { VegMark } from "@/components/ui/VegMark";
import { useAddToOrder } from "./add-to-order";
import { DIM_PHOTOS_IN_DARK } from "./section-id";

/** The menu's one navy slab: the featured "For the interval" combo. */
export function FeaturedCard({ product }: { product: Product }) {
  const openSheet = useAppStore((s) => s.openSheet);
  const inCart = useProductCartQuantity(product.id);
  const timeline = useSessionTimeline();
  const now = useNow(30_000);
  const add = useAddToOrder();
  const open = () => openSheet({ type: "product", productId: product.id });

  let hint = `Serves ${product.serves ?? 2} · packed to carry back in one trip`;
  if (timeline?.phase === "interval") hint = "Interval is on · packed for one trip back";
  else if (timeline?.orderBy && now < timeline.orderBy) hint = `Order by ${formatClock(timeline.orderBy)} to beat the interval queue`;
  else if (timeline?.msToInterval) hint = `Interval in ${Math.max(1, Math.round(timeline.msToInterval / 60_000))} min · order now to collect on time`;

  return (
    <Card tone="hero" radius="lg" padding="none" className="overflow-hidden" aria-label={`Featured: ${product.name}`} role="group">
      <div className="flex gap-4 p-3 pr-4">
        <div className={cn("w-30 shrink-0 self-start max-[359px]:w-22 [&_img]:scale-115", DIM_PHOTOS_IN_DARK)}>
          <ProductImage item={product} radius="sm" eager />
        </div>
        <div className="flex min-w-0 flex-1 flex-col pt-1">
          <p className="text-overline text-hero-accent">For the interval</p>
          <h3 className="mt-1 text-headline text-on-hero">
            <button
              type="button"
              onClick={open}
              className="text-left after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-focus"
            >
              {product.name}
            </button>
          </h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-caption text-on-hero-2">
            <VegMark veg={product.veg} />
            <span className="line-clamp-1">{product.caption}</span>
          </p>
          <div className="mt-auto flex items-center justify-between gap-2 pt-3">
            <span className="price text-headline text-on-hero">{formatINR(product.basePrice)}</span>
            <Button
              variant="accent"
              size="sm"
              leadingIcon={inCart > 0 ? Check : Plus}
              className="relative z-10"
              onClick={() => (product.quickAdd ? add(product) : open())}
              aria-label={inCart > 0 ? `${product.name}: ${inCart} in your order. Add another` : `Add ${product.name}`}
            >
              {inCart > 0 ? `${inCart} added` : "Add"}
            </Button>
          </div>
        </div>
      </div>
      <p className="flex items-center gap-2 border-t border-hero-hairline px-4 py-2.5 text-caption text-on-hero-2">
        <Clock size={14} strokeWidth={1.75} aria-hidden className="shrink-0 text-hero-accent" />
        {hint}
      </p>
    </Card>
  );
}
