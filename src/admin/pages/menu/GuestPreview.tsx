/* What guests see: the real guest-app ProductCard (grid and row variants), read-only. */
import type { Product } from "@/types";
import { ProductCard } from "@/components/ui/ProductCard";
import { cn } from "@/lib/cn";

export function GuestPreview({ product, className, note }: { product: Product; className?: string; note?: string }) {
  return (
    <section aria-label="Guest app preview" className={cn("rounded-sm border border-hairline bg-tonal p-4", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="text-overline text-fg-2">Guest app preview</p>
        <p className="text-caption text-fg-2">{note ?? "Read-only. Prices before 5% GST, as on the menu."}</p>
      </div>
      {/* inert: the card's own taps (add, favourite, open) would act on the guest cart. */}
      <div inert className="grid grid-cols-[11rem_1fr] items-start gap-4">
        <div className="select-none">
          <ProductCard product={product} variant="grid" />
        </div>
        <div className="min-w-0 rounded-sm bg-surface select-none">
          <ProductCard product={product} variant="row" />
        </div>
      </div>
    </section>
  );
}
