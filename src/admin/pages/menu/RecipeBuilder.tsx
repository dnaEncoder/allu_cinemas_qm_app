/* New item, step 3: an inline base recipe (or a copy of another item's), with the food cost worked out
   live against the category target. Option-specific cost lines are added on the Recipes page later. */
import { Plus, Trash2 } from "lucide-react";
import type { ProductCategory } from "@/types";
import { CATEGORY_LABEL } from "../../data/entities";
import * as F from "../../metrics/format";
import { useAdminData } from "../../metrics/hooks";
import { useAdminStore } from "../../state/store";
import { Combobox, IconBtn, NumberField, Select } from "../../ui";
import { Btn, CostMeter, Segmented } from "./common";
import { uid } from "./model";
import { recipeCost, type DraftLine, type RecipeDraft, type RecipeErrors } from "./recipeDraft";

export function RecipeBuilder({ value, onChange, errors, show, price, category }: { value: RecipeDraft; onChange: (r: RecipeDraft) => void; errors: RecipeErrors | null; show: boolean; price: number | null; category: ProductCategory | null }) {
  const { ctx } = useAdminData();
  const ingredients = useAdminStore((s) => s.ingredients);
  const recipes = useAdminStore((s) => s.recipes);
  const by = new Map(ingredients.map((i) => [i.id, i]));
  const e = show ? errors : null;
  const cost = recipeCost(value, ingredients);
  const target = category ? ctx.settings.targets.foodCostPct[category] : null;
  const pct = cost != null && price ? cost / price : null;
  const sources = ctx.catalog.filter((c) => !c.archived && recipes.some((r) => r.productId === c.product.id && r.base.length > 0));
  const set = (p: Partial<RecipeDraft>) => onChange({ ...value, ...p });
  const setLine = (u: string, p: Partial<DraftLine>) => set({ lines: value.lines.map((l) => (l.uid === u ? { ...l, ...p } : l)) });

  const copy = (pid: string) => {
    const r = recipes.find((x) => x.productId === pid);
    if (!r) return;
    set({ mode: "build", lines: r.base.map((l) => ({ uid: uid(), ingredientId: l.ingredientId, qty: l.qty })), wastage: Math.round(r.wastagePct * 1000) / 10, copiedFrom: pid });
  };

  return (
    <div className="space-y-5">
      <Segmented
        label="Recipe"
        value={value.mode}
        onChange={(m) => set(m === "build" && !value.lines.length ? { mode: m, lines: [{ uid: uid(), ingredientId: null, qty: null }] } : { mode: m })}
        options={[
          { value: "later", label: "Add later" },
          { value: "build", label: "Build it now" },
        ]}
      />
      {value.mode === "later" ? (
        <p className="rounded-sm bg-tonal px-4 py-3 text-label text-fg">
          The item goes live without a recipe. Until you add one on the Recipes page, it shows <span className="font-semibold">No recipe</span> in Menu and reports can't work out its food cost, margin or class.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Select<string>
              label="Start from"
              value={value.copiedFrom ?? "__none"}
              onChange={(v) => (v === "__none" ? set({ copiedFrom: null }) : copy(v))}
              options={[{ value: "__none", label: "Blank" }, ...sources.map((c) => ({ value: c.product.id, label: `Copy of ${c.product.name}` }))]}
            />
            {value.copiedFrom && <span className="pb-2 text-caption text-fg-2">Copied the base lines; adjust the quantities below.</span>}
          </div>
          <div className="overflow-hidden rounded-sm border border-hairline">
            <table className="w-full text-label">
              <caption className="sr-only">Recipe lines</caption>
              <thead>
                <tr className="border-b border-hairline text-left text-overline text-fg-2">
                  <th scope="col" className="py-2 pr-2 pl-4 font-semibold">
                    Ingredient
                  </th>
                  <th scope="col" className="w-32 px-2 font-semibold">
                    Quantity
                  </th>
                  <th scope="col" className="w-24 px-2 text-right font-semibold">
                    Cost · ₹
                  </th>
                  <th scope="col" className="w-12 pr-3">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {value.lines.map((l, k) => {
                  const ing = l.ingredientId ? by.get(l.ingredientId) : undefined;
                  return (
                    <tr key={l.uid} className="border-t border-hairline align-top first:border-t-0">
                      <td className="py-2 pr-2 pl-4">
                        <Combobox
                          label={`Ingredient ${k + 1}`}
                          showLabel={false}
                          value={l.ingredientId}
                          placeholder="Choose ingredient"
                          searchPlaceholder="Search ingredients"
                          onChange={(v) => setLine(l.uid, { ingredientId: v })}
                          groups={[{ label: "Ingredient library", options: ingredients.map((i) => ({ value: i.id, label: i.name, secondary: `${F.inr2(i.unitCost)} / ${i.unit} · ${i.supplier}` })) }]}
                          className="w-full"
                        />
                        {e?.ing[l.uid] && (
                          <p role="alert" className="mt-1 text-caption text-danger">
                            {e.ing[l.uid]}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <NumberField label={`Quantity of ${ing?.name ?? `ingredient ${k + 1}`}`} hideLabel value={l.qty} onChange={(v) => setLine(l.uid, { qty: v })} min={0} max={5000} decimals={ing?.unit === "each" ? 2 : 1} suffix={ing?.unit ?? ""} error={e?.qty[l.uid]} />
                      </td>
                      <td className="px-2 py-2 text-right">
                        <span className="inline-flex h-9 items-center tnum text-fg">{ing && l.qty ? F.inr2(ing.unitCost * l.qty) : F.DASH}</span>
                      </td>
                      <td className="py-2 pr-3">
                        <IconBtn icon={Trash2} size="sm" label={`Remove ${ing?.name ?? `line ${k + 1}`}`} onClick={() => set({ lines: value.lines.filter((x) => x.uid !== l.uid) })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="flex items-center justify-between gap-3 border-t border-hairline px-4 py-2">
              <Btn size="sm" variant="text" icon={Plus} onClick={() => set({ lines: [...value.lines, { uid: uid(), ingredientId: null, qty: null }] })} disabled={value.lines.length >= 15}>
                Add line
              </Btn>
              {e?.lines && (
                <p role="alert" className="text-caption text-danger">
                  {e.lines}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            <NumberField label="Wastage" suffix="%" value={value.wastage} onChange={(v) => set({ wastage: v })} min={0} max={30} decimals={1} error={e?.wastage} hint="Added on every line" className="w-32" />
            <div className="min-w-0 flex-1 rounded-sm border border-hairline px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-label text-fg-2">Food cost</p>
                <p className="adm-figure-sm text-fg">{cost != null ? F.inr2(cost) : F.DASH}</p>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-caption text-fg-2">{pct != null && target != null ? `${F.pct(pct, 1)} of ${F.inr(price!)} · ${category ? CATEGORY_LABEL[category] : ""} target ${F.pct(target, 0)}` : price ? "Add lines to see food cost %" : "Set a price on step 1"}</span>
                {pct != null && target != null && <CostMeter pct={pct} target={target} showValue={false} width="w-24" />}
              </div>
              {pct != null && price != null && cost != null && <p className="mt-1 text-caption text-fg-2">Margin {F.inr2(price - cost)} per unit</p>}
            </div>
          </div>
          <p className="text-caption text-fg-2">Costs for each option (a large tub, extra cheese) can be added on the Recipes page after the item is created.</p>
        </>
      )}
    </div>
  );
}
