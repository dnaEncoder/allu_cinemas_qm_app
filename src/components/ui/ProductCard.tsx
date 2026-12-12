import { AnimatePresence, motion } from "motion/react";
import { Bell, BellRing, Heart, Plus } from "lucide-react";
import type { Product } from "@/types";
import { cn } from "@/lib/cn";
import { formatClock, formatINR } from "@/lib/format";
import { emphasis, quick } from "@/lib/motion";
import { backInStockAt, hasFromPrice, isProductAvailable } from "@/lib/options";
import { useAppStore } from "@/store";
import { useIsFavourite, useNow, useProductCartQuantity } from "@/store/hooks";
import { defaultLineKey } from "@/store/selectors";
import { ProductImage } from "./ProductImage";
import { Stepper } from "./Stepper";
import { Tag } from "./Chip";
import { VegMark } from "./VegMark";

export interface ProductCardProps {
  product: Product;
  /** grid: 2-up card · row: dense list row, image right (88px) · wide: featured horizontal card */
  variant?: "grid" | "row" | "wide";
  /** Override what tapping the card does (default: open the customise sheet). */
  onOpen?: () => void;
  /** Sold-out "Notify me" handler (default: a toast only). */
  onNotify?: () => void;
  /** Sold-out item the user already asked to be notified about (shows "On your list"). */
  notifying?: boolean;
  className?: string;
}

/** Shared state + actions for a product card. */
function useProductCard(product: Product, onOpen?: () => void, onNotify?: () => void, notifying = false) {
  const now = useNow(30_000);
  const anchor = useAppStore((s) => s.sessionAnchor);
  const available = isProductAvailable(product, now, anchor);
  const backAt = backInStockAt(product, anchor);
  const key = defaultLineKey(product.id);
  const lineQty = useAppStore((s) => s.cartLines.find((l) => l.key === key)?.quantity ?? 0);
  const totalQty = useProductCartQuantity(product.id);
  const fav = useIsFavourite(product.id);
  const toggleFavourite = useAppStore((s) => s.toggleFavourite);
  const addToCart = useAppStore((s) => s.addToCart);
  const setLineQuantity = useAppStore((s) => s.setLineQuantity);
  const openSheet = useAppStore((s) => s.openSheet);
  const showToast = useAppStore((s) => s.showToast);

  const open = onOpen ?? (() => openSheet({ type: "product", productId: product.id }));
  const add = () => {
    if (!product.quickAdd) return open();
    addToCart(product.id);
  };
  const notify = onNotify ?? (() => showToast({ message: `We'll let you know when ${product.name} is back`, tone: "neutral" }));
  const setQty = (n: number) => key && setLineQuantity(key, n);
  const showStepper = product.quickAdd && lineQty > 0;
  return { available, backAt, lineQty, totalQty, fav, toggleFavourite, open, add, notify, notifying, setQty, showStepper };
}

function PriceLabel({ product, className }: { product: Product; className?: string }) {
  return (
    // nowrap + a caption-size "from": keeps "from ₹270" on one line in 2-up grids at 320px.
    <span className={cn("price whitespace-nowrap text-card-title text-fg", className)}>
      {hasFromPrice(product) && <span className="text-caption font-normal text-fg-2">from </span>}
      {formatINR(product.basePrice)}
    </span>
  );
}

/** Add button that morphs into a stepper (layout animation). */
function AddControl({
  product,
  state,
  size = "sm",
}: {
  product: Product;
  state: ReturnType<typeof useProductCard>;
  size?: "sm" | "md";
}) {
  if (!state.available) {
    return (
      <button
        type="button"
        onClick={state.notify}
        aria-pressed={state.notifying}
        aria-label={state.notifying ? `Notifying you about ${product.name}. Tap to cancel` : `Notify me when ${product.name} is back`}
        className="relative z-10 inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-tonal px-3.5 text-label text-on-tonal before:absolute before:-inset-1 before:content-[''] active:bg-tonal-strong"
      >
        {state.notifying ? <BellRing size={14} strokeWidth={2} aria-hidden className="text-mark" /> : <Bell size={14} strokeWidth={2} aria-hidden />}
        {state.notifying ? "Notifying" : "Notify me"}
      </button>
    );
  }
  return (
    <div className="relative z-10">
      <motion.div layout transition={emphasis} className="relative overflow-hidden rounded-full bg-primary text-on-primary" style={{ borderRadius: 999 }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {state.showStepper ? (
            <motion.div key="stepper" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={quick}>
              <Stepper value={state.lineQty} onChange={state.setQty} label={product.name} size={size} tone="primary" />
            </motion.div>
          ) : (
            <motion.button
              key="add"
              type="button"
              onClick={state.add}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={quick}
              aria-label={`${product.quickAdd ? `Add ${product.name}` : `Choose options for ${product.name}`}${state.totalQty > 0 ? `, ${state.totalQty} in your order` : ""}`}
              className={cn(
                "relative flex items-center justify-center",
                size === "md" ? "size-11" : "size-9 before:absolute before:-inset-1 before:content-['']",
              )}
            >
              <Plus size={size === "md" ? 20 : 18} strokeWidth={2.25} aria-hidden />
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>
      {/* Count badge sits outside the clipped pill so it isn't cut by the rounded mask. */}
      {!state.showStepper && state.totalQty > 0 && (
        <span aria-hidden className="pointer-events-none absolute -right-1 -top-1 flex size-4.5 items-center justify-center rounded-full bg-accent text-overline normal-case tracking-normal text-on-accent ring-2 ring-surface tnum">
          {state.totalQty}
        </span>
      )}
    </div>
  );
}

function FavButton({ product, state, className }: { product: Product; state: ReturnType<typeof useProductCard>; className?: string }) {
  return (
    <motion.button
      type="button"
      aria-pressed={state.fav}
      aria-label={state.fav ? `Remove ${product.name} from favourites` : `Save ${product.name} to favourites`}
      onClick={() => state.toggleFavourite(product.id)}
      whileTap={{ scale: 0.85 }}
      className={cn(
        "absolute z-10 flex size-9 items-center justify-center rounded-full glass before:absolute before:-inset-1 before:content-['']",
        state.fav ? "text-danger" : "text-fg",
        className,
      )}
    >
      <Heart size={18} strokeWidth={1.75} fill={state.fav ? "currentColor" : "none"} aria-hidden />
    </motion.button>
  );
}

function StatusTag({ product, state }: { product: Product; state: ReturnType<typeof useProductCard> }) {
  if (!state.available) {
    return <Tag tone="neutral">{state.backAt ? `Back at ${formatClock(state.backAt)}` : "Sold out"}</Tag>;
  }
  const tag = product.tags[0];
  if (!tag) return null;
  return <Tag tone={tag === "Bestseller" ? "accent" : "neutral"}>{tag === "Quick" ? `${product.prepMinutes} min` : tag}</Tag>;
}

/** Title as a stretched button: the whole card opens the sheet; inner controls sit above it (z-10). */
function OpenTitle({ product, open, className }: { product: Product; open: () => void; className?: string }) {
  return (
    <h3 className={cn("text-card-title text-fg line-clamp-2", className)}>
      <button type="button" onClick={open} className="text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-focus">
        {product.name}
      </button>
    </h3>
  );
}

/**
 * Product card. Grid (2-up), row (dense list) and wide (featured) variants.
 * Add morphs into a stepper (quick-add items) or opens the customise sheet.
 * Favourite heart, tag chip, veg mark, sold-out state ("Back at 8:30 PM" + Notify).
 */
export function ProductCard({ product, variant = "grid", onOpen, onNotify, notifying, className }: ProductCardProps) {
  const state = useProductCard(product, onOpen, onNotify, notifying);
  const soldOut = !state.available;

  if (variant === "row") {
    return (
      <article className={cn("relative flex items-start gap-3 py-3", className)} aria-label={product.name}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <VegMark veg={product.veg} />
            <StatusTag product={product} state={state} />
          </div>
          <OpenTitle product={product} open={state.open} />
          <p className="line-clamp-1 text-caption text-fg-2">{product.caption}</p>
          <PriceLabel product={product} className="mt-1" />
        </div>
        <div className="relative w-22 shrink-0 pb-4">
          <ProductImage item={product} radius="sm" dimmed={soldOut} />
          <div className="absolute inset-x-0 bottom-0 flex justify-center">
            <AddControl product={product} state={state} />
          </div>
        </div>
      </article>
    );
  }

  if (variant === "wide") {
    return (
      <article
        className={cn("relative flex gap-4 rounded-md border border-hairline bg-surface p-2 pr-4", className)}
        aria-label={product.name}
      >
        <div className="relative w-32 shrink-0">
          <ProductImage item={product} radius="xs" dimmed={soldOut} />
          <div className="absolute left-1.5 top-1.5">
            <StatusTag product={product} state={state} />
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col py-1.5">
          <div className="flex items-center gap-2">
            <VegMark veg={product.veg} />
            {product.serves && <span className="text-caption text-fg-2">Serves {product.serves}</span>}
          </div>
          <OpenTitle product={product} open={state.open} className="mt-1 text-headline" />
          <p className="mt-0.5 line-clamp-2 text-caption text-fg-2">{product.caption}</p>
          <div className="mt-auto flex items-center justify-between pt-2">
            <PriceLabel product={product} />
            <AddControl product={product} state={state} />
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "relative flex flex-col rounded-md border border-hairline bg-surface p-2 transition-shadow duration-(--dur-quick) active:shadow-raised",
        className,
      )}
      aria-label={product.name}
    >
      <div className="relative">
        <ProductImage item={product} radius="xs" dimmed={soldOut} />
        <div className="absolute left-1.5 top-1.5">
          <StatusTag product={product} state={state} />
        </div>
        <FavButton product={product} state={state} className="absolute right-1 top-1" />
      </div>
      <div className="flex flex-1 flex-col px-1 pb-0.5 pt-2.5">
        <div className="flex items-start gap-1.5">
          <VegMark veg={product.veg} className="mt-0.75" />
          <OpenTitle product={product} open={state.open} />
        </div>
        <p className="mt-0.5 line-clamp-1 text-caption text-fg-2">{product.caption}</p>
        <div className="mt-auto flex min-h-11 items-center justify-between gap-2 pt-2">
          {!state.showStepper && <PriceLabel product={product} />}
          <div className={cn(state.showStepper && "ml-auto")}>
            <AddControl product={product} state={state} />
          </div>
        </div>
      </div>
    </article>
  );
}
