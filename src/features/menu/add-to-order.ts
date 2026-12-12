/* Add to the cart with an "Added · Undo" toast. The cart bar bump comes from addToCart. */
import { useCallback } from "react";
import type { Product, Selections } from "@/types";
import { lineKeyFor, defaultSelections } from "@/lib/options";
import { useAppStore } from "@/store";

export function useAddToOrder() {
  const addToCart = useAppStore((s) => s.addToCart);
  const setLineQuantity = useAppStore((s) => s.setLineQuantity);
  const showToast = useAppStore((s) => s.showToast);

  return useCallback(
    (product: Product, selections?: Selections, qty = 1, opts: { toast?: boolean } = {}) => {
      const sel = selections ?? defaultSelections(product);
      const key = lineKeyFor(product.id, sel);
      const before = useAppStore.getState().cartLines.find((l) => l.key === key)?.quantity ?? 0;
      const line = addToCart(product.id, sel, qty);
      if (!line || opts.toast === false) return line;
      showToast({
        message: qty > 1 ? `Added ${qty} × ${product.name}` : `Added ${product.name}`,
        tone: "success",
        action: { label: "Undo", onAction: () => setLineQuantity(line.key, before) },
      });
      return line;
    },
    [addToCart, setLineQuantity, showToast],
  );
}
