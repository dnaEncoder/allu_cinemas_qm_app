/* Ingredient unit-cost edits shared by the recipe editor and the ingredient library. */
import type { Ingredient } from "../../data/types";
import { useAdminStore } from "../../state/store";
import { SILENT, withUndo } from "../menu/common";

export const unitCostText = (v: number, u: Ingredient["unit"]) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: v < 1 ? 2 : 2, maximumFractionDigits: v < 0.1 ? 3 : 2 })}${u === "each" ? " each" : ` / ${u}`}`;

/** Ingredient unit-cost edit with the blast radius in the toast ("4 recipes, 2 combos updated"). */
export function editIngredientCost(ing: Ingredient, next: number, usedIn: string[], isCombo: (id: string) => boolean) {
  const combos = usedIn.filter(isCombo).length;
  const recipes = usedIn.length - combos;
  const parts = [recipes ? `${recipes} ${recipes === 1 ? "recipe" : "recipes"}` : null, combos ? `${combos} ${combos === 1 ? "combo" : "combos"}` : null].filter(Boolean);
  withUndo(
    () => useAdminStore.getState().setIngredientCost(ing.id, next, SILENT),
    `${ing.name} ${unitCostText(ing.unitCost, ing.unit)} → ${unitCostText(next, ing.unit)}`,
    parts.length ? `${parts.join(", ")} updated · margins and reports recomputed` : "Not used in any recipe yet",
  );
}
