import { AnimatePresence, motion } from "motion/react";
import { Bell, BellRing, Plus } from "lucide-react";
import type { Product } from "@/types";
import { cn } from "@/lib/cn";
import { emphasis, quick } from "@/lib/motion";
import { isProductAvailable } from "@/lib/options";
import { useAppStore } from "@/store";
import { useNow, useProductCartQuantity } from "@/store/hooks";
import { defaultLineKey } from "@/store/selectors";
import { Stepper } from "@/components/ui/Stepper";
import { useAddToOrder } from "./add-to-order";
import { useNotifyMe } from "./notify";

export interface QuickAddProps {
  product: Product;
  /** Called instead of opening the customise sheet for configurable items. */
  onOpen?: () => void;
  className?: string;
}

/**
 * Compact add control for search results and the "Goes well with" rail.
 * Simple items: + morphs into a stepper bound to the default configuration.
 * Configurable items: opens the customise sheet. Sold out: Notify me.
 */
export function QuickAdd({ product, onOpen, className }: QuickAddProps) {
  const now = useNow(30_000);
  const anchor = useAppStore((s) => s.sessionAnchor);
  const openSheet = useAppStore((s) => s.openSheet);
  const setLineQuantity = useAppStore((s) => s.setLineQuantity);
  const key = defaultLineKey(product.id);
  const lineQty = useAppStore((s) => s.cartLines.find((l) => l.key === key)?.quantity ?? 0);
  const totalQty = useProductCartQuantity(product.id);
  const add = useAddToOrder();
  const notify = useNotifyMe();

  const open = onOpen ?? (() => openSheet({ type: "product", productId: product.id }));

  if (!isProductAvailable(product, now, anchor)) {
    const on = notify.isNotifying(product.id);
    return (
      <button
        type="button"
        onClick={() => notify.toggle(product)}
        aria-pressed={on}
        aria-label={on ? `Notifying you about ${product.name}. Tap to cancel` : `Notify me when ${product.name} is back`}
        className={cn(
          "relative inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-tonal px-3.5 text-label text-on-tonal before:absolute before:-inset-1 before:content-[''] active:bg-tonal-strong",
          className,
        )}
      >
        {on ? <BellRing size={14} strokeWidth={2} aria-hidden className="text-mark" /> : <Bell size={14} strokeWidth={2} aria-hidden />}
        {on ? "Notifying" : "Notify me"}
      </button>
    );
  }

  const showStepper = product.quickAdd && lineQty > 0;
  return (
    <div className={cn("relative", className)}>
      <motion.div layout transition={emphasis} className="relative overflow-hidden bg-primary text-on-primary" style={{ borderRadius: 999 }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {showStepper && key ? (
            <motion.div key="stepper" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={quick}>
              <Stepper value={lineQty} onChange={(n) => setLineQuantity(key, n)} label={product.name} size="sm" tone="primary" />
            </motion.div>
          ) : (
            <motion.button
              key="add"
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={quick}
              onClick={() => (product.quickAdd ? add(product, undefined, 1, { toast: false }) : open())}
              aria-label={`${product.quickAdd ? `Add ${product.name}` : `Choose options for ${product.name}`}${totalQty > 0 ? `, ${totalQty} in your order` : ""}`}
              className="relative flex size-9 items-center justify-center before:absolute before:-inset-1 before:content-['']"
            >
              <Plus size={18} strokeWidth={2.25} aria-hidden />
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>
      {!showStepper && totalQty > 0 && (
        <span aria-hidden className="pointer-events-none absolute -right-1 -top-1 flex size-4.5 items-center justify-center rounded-full bg-accent text-overline normal-case tracking-normal text-on-accent ring-2 ring-surface tnum">
          {totalQty}
        </span>
      )}
    </div>
  );
}
