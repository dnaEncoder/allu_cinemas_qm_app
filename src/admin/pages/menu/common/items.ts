/* Per-item figures for Menu, Recipes and What-if, read from the shared metric layer (one aggregate
   at item grain over the global slice). Items with no history (created in the admin) get the same
   registry formulas through a synthesised empty accumulator, so they show cost and margin with zero
   units and no class. */
import { useMemo } from "react";
import type { ProductCategory } from "@/types";
import { CATEGORY_LABEL } from "../../../data/entities";
import type { CatalogItem } from "../../../data/types";
import { newAcc, type Acc } from "../../../metrics/acc";
import type { MetricCtx } from "../../../metrics/context";
import { useAdminData, useAggregate, useGrid } from "../../../metrics/hooks";
import { meClassLabel, metricValue, type MeClass } from "../../../metrics/registry";

export interface ItemRow {
  id: string;
  idx: number;
  item: CatalogItem;
  name: string;
  category: ProductCategory;
  categoryLabel: string;
  veg: boolean;
  price: number;
  /** Seeded (or creation) price, for the "edited" dot. */
  basePrice: number;
  edited: boolean;
  /** Default-configuration food cost (null = no recipe yet). */
  cost: number | null;
  foodCostPct: number | null;
  target: number;
  margin: number | null;
  marginPct: number | null;
  intervalFit: number | null;
  units: number;
  net: number;
  cogs: number;
  contribution: number;
  popularity: number | null;
  cls: MeClass | null;
  mix: number | null;
  isNew: boolean;
  archived: boolean;
  available: boolean;
  hasRecipe: boolean;
  prepMinutes: number;
  /** Units per day across the slice (sparkline). */
  spark: number[];
}

function accFor(map: Map<string, Acc>, id: string, idx: number): Acc {
  const hit = map.get(id);
  if (hit) return hit;
  const a = newAcc(id);
  a.productIdx = idx;
  return a;
}

export function buildItemRows(ctx: MetricCtx, byItem: Map<string, Acc>, spark?: Map<string, number[]>): ItemRow[] {
  const recipes = new Set(ctx.cost.catalog.map((c) => c.product.id).filter((id) => ctx.cost.breakdown(id) != null));
  return ctx.catalog.map((item, idx) => {
    const p = item.product;
    const a = accFor(byItem, p.id, idx);
    const v = (id: string) => metricValue(id, a, ctx);
    const clsCode = a.units > 0 ? v("me_class") : null;
    return {
      id: p.id,
      idx,
      item,
      name: p.name,
      category: p.category,
      categoryLabel: CATEGORY_LABEL[p.category],
      veg: p.veg,
      price: item.price,
      basePrice: p.basePrice,
      edited: item.price !== p.basePrice,
      cost: v("food_cost"),
      foodCostPct: v("food_cost_pct"),
      target: ctx.settings.targets.foodCostPct[p.category],
      margin: v("unit_margin"),
      marginPct: v("margin_pct"),
      intervalFit: v("interval_fit"),
      units: a.units,
      net: a.net,
      cogs: a.cogs,
      contribution: a.net - a.cogs,
      popularity: a.units > 0 ? v("popularity_index") : null,
      cls: clsCode == null ? null : meClassLabel(clsCode),
      mix: a.units > 0 ? v("mix_share") : null,
      isNew: item.createdInAdmin,
      archived: item.archived,
      available: item.available,
      hasRecipe: recipes.has(p.id),
      prepMinutes: item.prepMinutes,
      spark: spark?.get(p.id) ?? [],
    };
  });
}

/** Rows for every catalog item (archived included; filter at the call site). */
export function useItemRows(opts?: { spark?: boolean }): ItemRow[] {
  const { ctx } = useAdminData();
  const byItem = useAggregate("item");
  const grid = useGrid("units", "item", "day");
  const withSpark = opts?.spark ?? false;
  return useMemo(() => {
    let spark: Map<string, number[]> | undefined;
    if (withSpark) {
      spark = new Map();
      const colIdx = new Map(grid.cols.map((c, i) => [c.key, i]));
      for (const r of grid.rows) spark.set(r.key, new Array(grid.cols.length).fill(0));
      for (const c of grid.cells) {
        const arr = spark.get(c.row);
        const i = colIdx.get(c.col);
        if (arr && i != null) arr[i] = c.value ?? 0;
      }
    }
    return buildItemRows(ctx, byItem, spark);
  }, [ctx, byItem, grid, withSpark]);
}

export type CostStatus = "ok" | "warning" | "danger" | "none";
/** Food cost % against its category target, same bands as the kit's MeterList: over → warning, over by 10% of the target → danger. */
export function costStatus(pct: number | null, target: number): CostStatus {
  if (pct == null) return "none";
  if (pct <= target) return "ok";
  return pct > target * 1.1 ? "danger" : "warning";
}

export const CLASS_ORDER: MeClass[] = ["Star", "Plowhorse", "Puzzle", "Dog"];
export const CLASS_ACTION: Record<MeClass, string> = {
  Star: "Keep and feature",
  Plowhorse: "Reprice or re-cost",
  Puzzle: "Promote or reposition",
  Dog: "Fix or drop",
};
