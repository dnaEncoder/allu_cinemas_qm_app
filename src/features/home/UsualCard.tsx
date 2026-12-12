import { AnimatePresence, motion } from "motion/react";
import { Plus, RotateCcw } from "lucide-react";
import { getProduct } from "@/data/products";
import { describeSelections, lineKeyFor, unitPriceFor } from "@/lib/options";
import { formatINR } from "@/lib/format";
import { emphasis, quick } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useUsual } from "@/store/hooks";
import { ProductImage } from "@/components/ui/ProductImage";
import { Stepper } from "@/components/ui/Stepper";
import { VegMark } from "@/components/ui/VegMark";

/** "Your usual": the most-ordered configuration, one tap to add exactly that again. */
export function UsualCard() {
  const usual = useUsual();
  const product = getProduct(usual.productId);
  const key = lineKeyFor(usual.productId, usual.selections);
  const qty = useAppStore((s) => s.cartLines.find((l) => l.key === key)?.quantity ?? 0);
  const addToCart = useAppStore((s) => s.addToCart);
  const setLineQuantity = useAppStore((s) => s.setLineQuantity);
  const openSheet = useAppStore((s) => s.openSheet);
  if (!product) return null;

  const summary = describeSelections(product, usual.selections);
  const price = unitPriceFor(product, usual.selections);
  const history = usual.count > 1 ? `Ordered ${usual.count}×` : usual.count === 1 ? "Ordered once" : "Tonight's favourite";

  return (
    <article className="relative flex items-center gap-3 rounded-md border border-hairline bg-surface p-2 pr-3" aria-label={`Your usual: ${product.name}`}>
      <ProductImage item={product} radius="xs" size={72} />
      <div className="min-w-0 flex-1 py-1">
        <p className="flex items-center gap-1 text-caption text-fg-2">
          <RotateCcw size={12} strokeWidth={2} aria-hidden />
          {history}
        </p>
        <h3 className="mt-0.5 flex items-start gap-1.5 text-card-title text-fg">
          <VegMark veg={product.veg} className="mt-0.75" />
          <button
            type="button"
            onClick={() => openSheet({ type: "product", productId: product.id })}
            className="min-w-0 text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-focus"
          >
            <span className="line-clamp-2">{product.name}</span>
          </button>
        </h3>
        <p className="mt-0.5 line-clamp-1 text-caption text-fg-2">{summary}</p>
        <p className="price mt-1 text-card-title text-fg">{formatINR(price)}</p>
      </div>
      <motion.div layout transition={emphasis} className="relative z-10 overflow-hidden rounded-full bg-primary text-on-primary" style={{ borderRadius: 999 }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {qty > 0 ? (
            <motion.div key="stepper" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={quick}>
              <Stepper value={qty} onChange={(n) => setLineQuantity(key, n)} label={`${product.name}, ${summary}`} size="sm" tone="primary" />
            </motion.div>
          ) : (
            <motion.button
              key="add"
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={quick}
              onClick={() => addToCart(product.id, usual.selections)}
              aria-label={`Add your usual: ${product.name}, ${summary}`}
              className="flex h-11 min-w-11 items-center justify-center gap-1.5 px-4 text-label max-[359px]:px-0"
            >
              <Plus size={18} strokeWidth={2.25} aria-hidden />
              <span className="max-[359px]:sr-only">Add</span>
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>
    </article>
  );
}
