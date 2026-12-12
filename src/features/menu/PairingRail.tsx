import type { Product } from "@/types";
import { getProduct } from "@/data/products";
import { formatINR } from "@/lib/format";
import { ProductImage } from "@/components/ui/ProductImage";
import { QuickAdd } from "./QuickAdd";

export interface PairingRailProps {
  product: Product;
  /** Open another product in the same sheet. */
  onOpen: (p: Product) => void;
  /** Hide quick add (group mode: everything goes through the sheet). */
  quickAdd?: boolean;
}

/** "Goes well with": a compact horizontal rail from `pairsWith`. */
export function PairingRail({ product, onOpen, quickAdd = true }: PairingRailProps) {
  const pairs = product.pairsWith.map(getProduct).filter((p): p is Product => !!p);
  if (!pairs.length) return null;
  return (
    <section aria-labelledby="pairs-heading" className="border-t border-hairline pt-5">
      <h3 id="pairs-heading" className="mb-3 text-headline text-fg">
        Goes well with
      </h3>
      <ul className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
        {pairs.map((p) => (
          <li key={p.id} className="relative flex w-64 shrink-0 items-center gap-3 rounded-md border border-hairline bg-surface p-2 pr-3">
            <ProductImage item={p} radius="xs" size={56} />
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onOpen(p)}
                className="line-clamp-2 text-left text-label text-fg after:absolute after:inset-0 after:rounded-md after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-focus"
              >
                {p.name}
              </button>
              <p className="price text-caption text-fg-2">{formatINR(p.basePrice)}</p>
            </div>
            {quickAdd && <QuickAdd product={p} onOpen={() => onOpen(p)} className="z-10" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
