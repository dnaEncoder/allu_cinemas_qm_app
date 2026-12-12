/* Product option helpers: defaults, pricing, validation, summaries. Pure functions. */
import type { OptionGroup, Product, Selections } from "@/types";

/** Default selections for a product (options marked `default`). */
export function defaultSelections(product: Product): Selections {
  const out: Selections = {};
  for (const group of product.optionGroups) {
    const defaults = group.options.filter((o) => o.default).map((o) => o.id);
    out[group.id] = defaults.slice(0, group.max);
  }
  return out;
}

/** basePrice + sum of selected option deltas. Never below 0. */
export function unitPriceFor(product: Product, selections: Selections): number {
  let price = product.basePrice;
  for (const group of product.optionGroups) {
    const selected = selections[group.id] ?? [];
    for (const optionId of selected) {
      const option = group.options.find((o) => o.id === optionId);
      if (option) price += option.priceDelta;
    }
  }
  return Math.max(0, price);
}

/** Stable key for a product configuration: "productId|group:a+b|group2:c". */
export function lineKeyFor(productId: string, selections: Selections): string {
  const parts = Object.keys(selections)
    .sort()
    .filter((g) => (selections[g] ?? []).length > 0)
    .map((g) => `${g}:${[...(selections[g] ?? [])].sort().join("+")}`);
  return [productId, ...parts].join("|");
}

/** "Large · Salted · Coke · Extra cheese" (skips nothing; keeps group order). */
export function describeSelections(product: Product, selections: Selections): string {
  const names: string[] = [];
  for (const group of product.optionGroups) {
    for (const id of selections[group.id] ?? []) {
      const option = group.options.find((o) => o.id === id);
      if (option) names.push(option.name);
    }
  }
  return names.join(" · ");
}

/** Group requirement label: "Required", "Pick 1", "Pick up to 2", "Optional". */
export function groupRequirementLabel(group: OptionGroup): string {
  if (!group.required) return group.max > 1 ? `Optional · up to ${group.max}` : "Optional";
  if (group.type === "single") return group.display === "tiles" ? "Required" : "Pick 1";
  if (group.min === group.max) return `Pick ${group.max}`;
  return `Pick up to ${group.max}`;
}

/** Validation errors keyed by group id. Empty object = valid. */
export function validateSelections(product: Product, selections: Selections): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const group of product.optionGroups) {
    const count = (selections[group.id] ?? []).length;
    if (group.required && count < Math.max(1, group.min)) errors[group.id] = `Choose ${group.name.toLowerCase()}`;
    else if (count > group.max) errors[group.id] = `Up to ${group.max}`;
  }
  return errors;
}

/** True when options can raise the price, so cards should read "from ₹X". */
export function hasFromPrice(product: Product): boolean {
  return product.optionGroups.some((g) => g.options.some((o) => o.priceDelta > 0));
}

/**
 * Availability at `now`. A sold-out item with `soldOutUntil` comes back at
 * sessionAnchor + soldOutUntil minutes.
 */
export function isProductAvailable(product: Product, now: number, sessionAnchor: number | null): boolean {
  if (product.available) return true;
  if (product.soldOutUntil == null || sessionAnchor == null) return false;
  return now >= sessionAnchor + product.soldOutUntil * 60_000;
}

/** App-time ms a sold-out item is back, or null. */
export function backInStockAt(product: Product, sessionAnchor: number | null): number | null {
  if (product.available || product.soldOutUntil == null || sessionAnchor == null) return null;
  return sessionAnchor + product.soldOutUntil * 60_000;
}
