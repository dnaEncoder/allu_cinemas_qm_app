/* Smart combo swap: popcorn + a fountain drink bought separately → Classic Popcorn Combo. Pure. */
import type { CartLine, Selections } from "@/types";
import { getProduct } from "@/data/products";
import { defaultSelections, describeSelections, lineKeyFor, unitPriceFor } from "@/lib/options";

export const COMBO_PRODUCT_ID = "classic-popcorn-combo";

/** Loose popcorn → the combo's flavour option. Peri-peri isn't a combo flavour. */
const POPCORN_FLAVOUR: Record<string, string> = {
  "salted-popcorn": "salted",
  "caramel-popcorn": "caramel",
};

export interface ComboSwap {
  popcorn: CartLine;
  drink: CartLine;
  /** How many pairs get swapped. */
  pairs: number;
  selections: Selections;
  /** Combo unit price for this configuration. */
  comboUnitPrice: number;
  /** Saving per pair (₹, > 0). */
  savingEach: number;
  /** Total saving across all pairs. */
  saving: number;
  /** "Regular · Salted · Coke" */
  summary: string;
  /** Stable identity, used to remember "Not now". */
  id: string;
}

/** Best popcorn + drink swap in the cart, or null when none saves money. */
export function findComboSwap(lines: CartLine[]): ComboSwap | null {
  const combo = getProduct(COMBO_PRODUCT_ID);
  if (!combo) return null;
  let best: ComboSwap | null = null;

  for (const popcorn of lines) {
    const flavour = POPCORN_FLAVOUR[popcorn.productId];
    if (!flavour) continue;
    for (const drink of lines) {
      if (drink.productId !== "coke") continue;
      const size = popcorn.selections.size?.[0] === "large" ? "large" : "regular";
      const variant = drink.selections.variant?.[0] === "coke-zero" ? "coke-zero" : "coke";
      const bigDrink = drink.selections.size?.[0] === "large";
      const selections: Selections = {
        ...defaultSelections(combo),
        size: [size],
        flavour: [flavour],
        drink: [variant],
        extras: bigDrink ? ["upsize-drink"] : [],
      };
      const comboUnitPrice = unitPriceFor(combo, selections);
      const savingEach = popcorn.unitPrice + drink.unitPrice - comboUnitPrice;
      if (savingEach <= 0) continue;
      const pairs = Math.min(popcorn.quantity, drink.quantity);
      const saving = savingEach * pairs;
      if (!best || saving > best.saving) {
        best = {
          popcorn,
          drink,
          pairs,
          selections,
          comboUnitPrice,
          savingEach,
          saving,
          summary: describeSelections(combo, selections),
          id: `${popcorn.key}+${drink.key}`,
        };
      }
    }
  }
  return best;
}

/** Key of the combo line a swap would create (for Undo). */
export function comboLineKey(swap: ComboSwap): string {
  return lineKeyFor(COMBO_PRODUCT_ID, swap.selections);
}
