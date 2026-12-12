/* Recipe costing (plan §3.6, §4.11). One CostTable per store revision; aggregation reads
   costOf(productIdx, optionMask) per line, so an ingredient edit reaches every recipe, combo,
   margin and contribution figure in the same tick. Margins are "at today's menu". */
import type { Product, Selections } from "@/types";
import { defaultSelections } from "@/lib/options";
import { optionBitsFor } from "../data/entities";
import type { CatalogItem, Ingredient, Recipe, RecipeLine } from "../data/types";

export interface CostLine {
  ingredientId: string;
  name: string;
  unit: Ingredient["unit"];
  qty: number;
  unitCost: number;
  cost: number;
  /** "Base", "Salted Popcorn (component)", "Large" … */
  source: string;
}

export interface CostBreakdown {
  lines: CostLine[];
  subtotal: number;
  wastage: number;
  total: number;
}

export interface CostTable {
  /** Unit cost for a catalog product and option mask (null when the item has no recipe). */
  costOf: (productIdx: number, mask: number) => number | null;
  /** Default-configuration unit cost. */
  defaultCost: (productIdx: number) => number | null;
  /** Current menu price for a product + mask (catalog price + current option deltas). */
  priceOf: (productIdx: number, mask: number) => number;
  /** Full breakdown for the recipe screen. */
  breakdown: (productId: string, selections?: Selections) => CostBreakdown | null;
  /** Recipes that use an ingredient (directly or through a component). */
  usedIn: (ingredientId: string) => string[];
  catalog: CatalogItem[];
  productIndex: Map<string, number>;
}

export function buildCostTable(catalog: CatalogItem[], ingredients: Ingredient[], recipes: Recipe[]): CostTable {
  const ing = new Map(ingredients.map((i) => [i.id, i]));
  const rec = new Map(recipes.map((r) => [r.productId, r]));
  const productIndex = new Map(catalog.map((c, i) => [c.product.id, i]));
  const bitsCache = catalog.map((c) => optionBitsFor(c.product));
  const memo: Map<number, number | null>[] = catalog.map(() => new Map());

  const lineCost = (l: RecipeLine) => l.qty * (ing.get(l.ingredientId)?.unitCost ?? 0);

  const selectionsFromHint = (p: Product, hint?: string): Selections => {
    const sel = defaultSelections(p);
    if (hint) {
      const [g, o] = hint.split(":");
      sel[g] = [o];
    }
    return sel;
  };

  const costOfSelections = (productId: string, sel: Selections, depth = 0): number | null => {
    const r = rec.get(productId);
    const idx = productIndex.get(productId);
    if (!r || idx == null || depth > 3) return null;
    let own = 0;
    for (const l of r.base) own += lineCost(l);
    const p = catalog[idx].product;
    for (const g of p.optionGroups) for (const o of sel[g.id] ?? []) for (const l of r.optionCosts[`${g.id}:${o}`] ?? []) own += lineCost(l);
    let comp = 0;
    for (const c of r.components ?? []) {
      const ci = productIndex.get(c.productId);
      if (ci == null) continue;
      const cc = costOfSelections(c.productId, selectionsFromHint(catalog[ci].product, c.optionHint), depth + 1);
      if (cc != null) comp += cc;
    }
    return own * (1 + r.wastagePct) + comp;
  };

  const costOf = (productIdx: number, mask: number): number | null => {
    const m = memo[productIdx];
    if (!m) return null;
    const hit = m.get(mask);
    if (hit !== undefined) return hit;
    const p = catalog[productIdx].product;
    const sel: Selections = {};
    for (const b of bitsCache[productIdx]) if (mask & (1 << b.bit)) (sel[b.groupId] ??= []).push(b.optionId);
    const v = costOfSelections(p.id, sel);
    m.set(mask, v);
    return v;
  };

  const defaultMask = (productIdx: number) => {
    const p = catalog[productIdx].product;
    const sel = defaultSelections(p);
    let mask = 0;
    for (const b of bitsCache[productIdx]) if ((sel[b.groupId] ?? []).includes(b.optionId)) mask |= 1 << b.bit;
    return mask;
  };

  const priceOf = (productIdx: number, mask: number): number => {
    const c = catalog[productIdx];
    let price = c.price;
    for (const b of bitsCache[productIdx]) if (mask & (1 << b.bit)) price += c.optionDeltas[b.key] ?? 0;
    return Math.max(0, price);
  };

  const breakdown = (productId: string, selections?: Selections): CostBreakdown | null => {
    const r = rec.get(productId);
    const idx = productIndex.get(productId);
    if (!r || idx == null) return null;
    const p = catalog[idx].product;
    const sel = selections ?? defaultSelections(p);
    const lines: CostLine[] = [];
    const push = (l: RecipeLine, source: string, factor = 1) => {
      const i = ing.get(l.ingredientId);
      if (!i) return;
      lines.push({ ingredientId: i.id, name: i.name, unit: i.unit, qty: l.qty, unitCost: i.unitCost, cost: l.qty * i.unitCost * factor, source });
    };
    for (const l of r.base) push(l, "Base", 1 + r.wastagePct);
    for (const g of p.optionGroups)
      for (const o of sel[g.id] ?? []) {
        const name = g.options.find((x) => x.id === o)?.name ?? o;
        for (const l of r.optionCosts[`${g.id}:${o}`] ?? []) push(l, name, 1 + r.wastagePct);
      }
    for (const c of r.components ?? []) {
      const ci = productIndex.get(c.productId);
      if (ci == null) continue;
      const cp = catalog[ci].product;
      const sub = breakdown(c.productId, selectionsFromHint(cp, c.optionHint));
      if (sub) for (const l of sub.lines) lines.push({ ...l, source: `${cp.name}${c.optionHint ? ` (${c.optionHint.split(":")[1]})` : ""}` });
    }
    const total = costOfSelections(productId, sel) ?? 0;
    const subtotal = lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
    return { lines, subtotal, wastage: total - subtotal, total };
  };

  const usedIn = (ingredientId: string): string[] => {
    const direct = new Set<string>();
    for (const r of recipes) {
      if (r.base.some((l) => l.ingredientId === ingredientId) || Object.values(r.optionCosts).some((ls) => ls.some((l) => l.ingredientId === ingredientId))) direct.add(r.productId);
    }
    // Combos reached through a component.
    let grew = true;
    while (grew) {
      grew = false;
      for (const r of recipes) if (!direct.has(r.productId) && (r.components ?? []).some((c) => direct.has(c.productId))) {
        direct.add(r.productId);
        grew = true;
      }
    }
    return [...direct];
  };

  return {
    costOf,
    defaultCost: (i) => costOf(i, defaultMask(i)),
    priceOf,
    breakdown,
    usedIn,
    catalog,
    productIndex,
  };
}

/** Default-configuration mask for a catalog item. */
export function defaultMaskFor(product: Product): number {
  const sel = defaultSelections(product);
  let mask = 0;
  for (const b of optionBitsFor(product)) if ((sel[b.groupId] ?? []).includes(b.optionId)) mask |= 1 << b.bit;
  return mask;
}
