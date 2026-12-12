import { useMemo } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BadgePercent, ChevronRight, Popcorn, X } from "lucide-react";
import type { CartLine, CartTotals } from "@/types";
import { POPULAR_PRODUCT_IDS, getProduct } from "@/data/products";
import { formatINR, formatPoints } from "@/lib/format";
import { isProductAvailable } from "@/lib/options";
import { emphasis } from "@/lib/motion";
import { getNow, useAppStore } from "@/store";
import { useNow } from "@/store/hooks";
import { ProductCard } from "@/components/ui/ProductCard";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Button } from "@/components/ui/Button";
import type { ComboSwap } from "./combo";
import { autoPickBestOffer, bestOffer, promoOptions, voucherOptions } from "./offers";

/* ---------- Offers & rewards row ---------- */

export function OffersRow({ totals }: { totals: CartTotals }) {
  const now = useNow(30_000);
  const openSheet = useAppStore((s) => s.openSheet);
  const lines = useAppStore((s) => s.cartLines);
  const vouchers = useAppStore((s) => s.vouchers);
  const points = useAppStore((s) => s.points);
  const voucherId = useAppStore((s) => s.appliedVoucherId);
  const promoCode = useAppStore((s) => s.promoCode);
  const voucher = vouchers.find((v) => v.id === voucherId);

  const available = useMemo(
    () => [...voucherOptions(vouchers, lines, now), ...promoOptions(lines)].filter((o) => o.ok).length,
    [vouchers, lines, now],
  );
  const best = useMemo(() => bestOffer(vouchers, lines, now), [vouchers, lines, now]);

  const applied: string[] = [];
  if (voucher && totals.voucherDiscount > 0) applied.push(voucher.title);
  if (promoCode && totals.promoDiscount > 0) applied.push(`${promoCode} applied`);
  if (totals.pointsDiscount > 0) applied.push("Points used");

  return (
    <button
      type="button"
      onClick={() => {
        autoPickBestOffer(getNow());
        openSheet({ type: "offers" });
      }}
      className="flex w-full items-center gap-3 rounded-md border border-hairline bg-surface p-4 text-left transition-colors duration-(--dur-instant) active:bg-tonal"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-mark">
        <BadgePercent size={20} strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-headline text-fg">Offers & rewards</span>
        {totals.discount > 0 ? (
          <span className="block text-caption text-fg-2">
            {applied.join(" · ")} · <span className="whitespace-nowrap font-semibold text-success">You save {formatINR(totals.discount)}</span>
          </span>
        ) : (
          <span className="block text-caption text-fg-2">
            {available > 0 && best
              ? `${available} ${available === 1 ? "offer" : "offers"} available · save up to ${formatINR(best.discount)}`
              : `${formatPoints(points)} points to use`}
          </span>
        )}
      </span>
      <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-3" />
    </button>
  );
}

/* ---------- Combo prompt ---------- */

export function ComboPrompt({ swap, onSwap, onDismiss }: { swap: ComboSwap | null; onSwap: () => void; onDismiss: () => void }) {
  const pop = swap ? getProduct(swap.popcorn.productId) : undefined;
  const drink = swap ? getProduct(swap.drink.productId) : undefined;
  return (
    <AnimatePresence initial={false}>
      {swap && pop && drink && (
        <motion.div
          key={swap.id}
          layout
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={emphasis}
          className="overflow-hidden"
        >
          <div role="region" aria-label="Combo suggestion" className="relative rounded-md border border-mark/30 bg-accent-soft p-4">
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss combo suggestion"
              className="absolute right-1 top-1 flex size-11 items-center justify-center rounded-full text-fg-2 active:bg-tonal"
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
            <div className="flex gap-3 pr-8">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-mark">
                <Popcorn size={20} strokeWidth={1.75} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-headline text-fg">
                  Make it a combo, save <span className="price">{formatINR(swap.saving)}</span>
                </p>
                <p className="mt-0.5 text-caption text-fg-2">
                  Swap {pop.name} + {drink.name}
                  {swap.pairs > 1 ? ` (×${swap.pairs})` : ""} for a Classic Popcorn Combo · {swap.summary}.
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-3 pl-13">
              <Button size="sm" variant="primary" onClick={onSwap}>
                Swap for {formatINR(swap.comboUnitPrice * swap.pairs)}
              </Button>
              <s className="price text-caption text-fg-2">{formatINR((swap.popcorn.unitPrice + swap.drink.unitPrice) * swap.pairs)}</s>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- Goes well with ---------- */

export function UpsellRail({ lines }: { lines: CartLine[] }) {
  const now = useNow(30_000);
  const anchor = useAppStore((s) => s.sessionAnchor);
  const products = useMemo(() => {
    const inCart = new Set(lines.map((l) => l.productId));
    const ids = [...lines.flatMap((l) => getProduct(l.productId)?.pairsWith ?? []), ...POPULAR_PRODUCT_IDS];
    const seen = new Set<string>();
    const out = [];
    for (const id of ids) {
      if (inCart.has(id) || seen.has(id)) continue;
      seen.add(id);
      const p = getProduct(id);
      if (p && isProductAvailable(p, now, anchor)) out.push(p);
      if (out.length === 6) break;
    }
    return out;
  }, [lines, now, anchor]);

  if (products.length === 0) return null;
  return (
    <section aria-labelledby="upsell-heading">
      <SectionHeader id="upsell-heading" title="Goes well with" subtitle="Picked for what's in your order" className="px-5" />
      <ul className="no-scrollbar flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1">
        {products.map((p) => (
          <li key={p.id} className="w-38 shrink-0 snap-start">
            <ProductCard product={p} variant="grid" />
          </li>
        ))}
      </ul>
    </section>
  );
}
