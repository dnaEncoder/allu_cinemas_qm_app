import type { Product } from "@/types";
import { cn } from "@/lib/cn";
import { formatClock, formatINR } from "@/lib/format";
import { backInStockAt, hasFromPrice, isProductAvailable } from "@/lib/options";
import { useAppStore } from "@/store";
import { useNow } from "@/store/hooks";
import { ProductImage } from "@/components/ui/ProductImage";
import { VegMark } from "@/components/ui/VegMark";
import { QuickAdd } from "./QuickAdd";
import { highlightParts, type SearchHit } from "./search";

function Highlighted({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  return (
    <>
      {highlightParts(text, query).map((part, i) =>
        part.match ? (
          <mark key={i} className="rounded-[4px] bg-accent-soft px-px text-highlight">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

export interface SearchResultRowProps {
  product: Product;
  query?: string;
  field?: SearchHit["field"];
  onOpen: (p: Product) => void;
}

/** Search result / popular row: thumb, highlighted name + snippet, price, quick add. */
export function SearchResultRow({ product, query = "", field = "name", onOpen }: SearchResultRowProps) {
  const now = useNow(30_000);
  const anchor = useAppStore((s) => s.sessionAnchor);
  const available = isProductAvailable(product, now, anchor);
  const backAt = backInStockAt(product, anchor);
  const snippet = field === "description" ? product.description : product.caption;

  return (
    <li className="relative flex items-center gap-3 py-3">
      <ProductImage item={product} radius="sm" dimmed={!available} size={64} />
      <div className="min-w-0 flex-1">
        <p className="flex items-start gap-1.5">
          <VegMark veg={product.veg} className="mt-0.75 shrink-0" />
          <button
            type="button"
            onClick={() => onOpen(product)}
            className="line-clamp-2 text-left text-card-title text-fg after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:outline-focus"
          >
            <Highlighted text={product.name} query={query} />
          </button>
        </p>
        <p className={cn("mt-0.5 text-caption text-fg-2", field === "description" ? "line-clamp-2" : "line-clamp-1")}>
          <Highlighted text={snippet} query={query} />
        </p>
        <p className="mt-1 text-label text-fg">
          {available ? (
            <span className="price">
              {hasFromPrice(product) && <span className="font-normal text-fg-2">from </span>}
              {formatINR(product.basePrice)}
            </span>
          ) : (
            <span className="text-fg-2">{backAt ? `Sold out · back at ${formatClock(backAt)}` : "Sold out"}</span>
          )}
        </p>
      </div>
      <QuickAdd product={product} onOpen={() => onOpen(product)} className="z-10 shrink-0" />
    </li>
  );
}
