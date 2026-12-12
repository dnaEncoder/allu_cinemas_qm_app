/* New-item recipe draft: types, validation and cost (pure). */
import type { Ingredient, Recipe } from "../../data/types";

export type RecipeMode = "later" | "build";
export interface DraftLine {
  uid: string;
  ingredientId: string | null;
  qty: number | null;
}
export interface RecipeDraft {
  mode: RecipeMode;
  lines: DraftLine[];
  wastage: number | null;
  copiedFrom: string | null;
}
export const emptyRecipe = (): RecipeDraft => ({ mode: "later", lines: [], wastage: 2, copiedFrom: null });

export interface RecipeErrors {
  lines?: string;
  wastage?: string;
  ing: Record<string, string>;
  qty: Record<string, string>;
}

export function validateRecipe(r: RecipeDraft): RecipeErrors | null {
  if (r.mode === "later") return null;
  const e: RecipeErrors = { ing: {}, qty: {} };
  if (!r.lines.length) e.lines = "Add at least one ingredient, or choose Add later";
  const seen = new Set<string>();
  for (const l of r.lines) {
    if (!l.ingredientId) e.ing[l.uid] = "Choose an ingredient";
    else if (seen.has(l.ingredientId)) e.ing[l.uid] = "Already listed";
    else seen.add(l.ingredientId);
    if (l.qty == null || l.qty <= 0) e.qty[l.uid] = "More than 0";
    else if (l.qty > 5000) e.qty[l.uid] = "Up to 5,000";
  }
  if (r.wastage == null || r.wastage < 0 || r.wastage > 30) e.wastage = "0 to 30%";
  return e.lines || e.wastage || Object.keys(e.ing).length || Object.keys(e.qty).length ? e : null;
}

export function recipeCost(r: RecipeDraft, ingredients: Ingredient[]): number | null {
  if (r.mode === "later") return null;
  const by = new Map(ingredients.map((i) => [i.id, i]));
  let sub = 0;
  let any = false;
  for (const l of r.lines) {
    const ing = l.ingredientId ? by.get(l.ingredientId) : null;
    if (ing && l.qty && l.qty > 0) {
      sub += ing.unitCost * l.qty;
      any = true;
    }
  }
  return any ? sub * (1 + (r.wastage ?? 0) / 100) : null;
}

export function toRecipe(r: RecipeDraft): Omit<Recipe, "productId"> | undefined {
  if (r.mode === "later") return undefined;
  return { base: r.lines.map((l) => ({ ingredientId: l.ingredientId!, qty: l.qty! })), optionCosts: {}, wastagePct: (r.wastage ?? 0) / 100 };
}
