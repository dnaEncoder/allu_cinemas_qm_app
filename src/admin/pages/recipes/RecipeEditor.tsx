/* Recipe editor (plan §4.11 tab 1, right column). Lines are the item's own base lines, the delta lines
   of the options chosen above, and component recipes (combos) shown read-only with a link. Every edit
   goes through the admin store, so food cost, margins, classes and every report move in the same tick. */
import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChefHat, CopyPlus, ExternalLink, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/cn";
import { defaultSelections, describeSelections } from "@/lib/options";
import type { Selections } from "@/types";
import { Bullet, SegmentedBar } from "../../charts";
import type { Ingredient, Recipe, RecipeLine } from "../../data/types";
import * as F from "../../metrics/format";
import { useAdminData } from "../../metrics/hooks";
import { useAdminStore } from "../../state/store";
import { useGlobalSearch } from "../../state/filters";
import { Combobox, EmptyState, IconBtn, InlineEdit, NumberField, Panel, Select, Tooltip } from "../../ui";
import { Btn, ClassBadge, NewBadge, SILENT, Segmented, ToggleChip, costStatus, withUndo, type ItemRow } from "../menu/common";
import { ProductImage } from "@/components/ui/ProductImage";
import { VegMark } from "@/components/ui/VegMark";
import { guestProductOf } from "../menu/common";
import { editIngredientCost, unitCostText } from "./ingredientEdit";

const unitLabel = (u: Ingredient["unit"]) => (u === "each" ? "" : ` ${u}`);
const qtyText = (q: number, u: Ingredient["unit"]) => `${q < 0 ? F.MINUS : ""}${Math.abs(q).toLocaleString("en-IN", { maximumFractionDigits: 2 })}${unitLabel(u)}`;
interface LineRow {
  key: string;
  ing: Ingredient;
  qty: number;
  cost: number;
  /** undefined = base line; "group:option" = option delta line; null = read-only component line. */
  optionKey: string | undefined | null;
}

export function RecipeEditor({ row }: { row: ItemRow }) {
  const { ctx } = useAdminData();
  const search = useGlobalSearch();
  const { search: fullSearch } = useLocation();
  const recipes = useAdminStore((s) => s.recipes);
  const ingredients = useAdminStore((s) => s.ingredients);
  const item = row.item;
  const product = item.product;
  const recipe = recipes.find((r) => r.productId === product.id);
  const ingById = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);
  const [sel, setSel] = useState<Selections>(() => defaultSelections(product));

  const isCombo = (id: string) => ctx.catalog.find((c) => c.product.id === id)?.product.category === "combos";
  const bd = ctx.cost.breakdown(product.id, sel);
  const defBd = ctx.cost.breakdown(product.id);
  const price = item.price + product.optionGroups.reduce((s, g) => s + (sel[g.id] ?? []).reduce((a, o) => a + (item.optionDeltas[`${g.id}:${o}`] ?? 0), 0), 0);
  const isDefault = describeSelections(product, sel) === describeSelections(product, defaultSelections(product));

  /* ----- lines ----- */
  const own: LineRow[] = [];
  const optionLines: { name: string; key: string; rows: LineRow[] }[] = [];
  const components: { id: string; name: string; hint?: string; rows: LineRow[]; total: number }[] = [];
  if (recipe) {
    for (const l of recipe.base) {
      const ing = ingById.get(l.ingredientId);
      if (ing) own.push({ key: `b:${l.ingredientId}`, ing, qty: l.qty, cost: l.qty * ing.unitCost, optionKey: undefined });
    }
    for (const g of product.optionGroups)
      for (const o of sel[g.id] ?? []) {
        const key = `${g.id}:${o}`;
        const list = recipe.optionCosts[key];
        if (!list?.length) continue;
        const name = g.options.find((x) => x.id === o)?.name ?? o;
        optionLines.push({
          name,
          key,
          rows: list.flatMap((l) => {
            const ing = ingById.get(l.ingredientId);
            return ing ? [{ key: `${key}:${l.ingredientId}`, ing, qty: l.qty, cost: l.qty * ing.unitCost, optionKey: key }] : [];
          }),
        });
      }
    for (const c of recipe.components ?? []) {
      const ci = ctx.catalog.find((x) => x.product.id === c.productId);
      if (!ci) continue;
      const hintSel = defaultSelections(ci.product);
      if (c.optionHint) {
        const [g, o] = c.optionHint.split(":");
        hintSel[g] = [o];
      }
      const sub = ctx.cost.breakdown(c.productId, hintSel);
      components.push({
        id: c.productId,
        name: ci.product.name,
        hint: c.optionHint ? ci.product.optionGroups.flatMap((g) => g.options).find((o) => `${c.optionHint}`.endsWith(`:${o.id}`))?.name : undefined,
        total: sub?.total ?? 0,
        rows: (sub?.lines ?? []).map((l, i) => ({ key: `c:${c.productId}:${i}`, ing: ingById.get(l.ingredientId)!, qty: l.qty, cost: l.qty * l.unitCost, optionKey: null })).filter((r) => r.ing),
      });
    }
  }
  const total = bd?.total ?? 0;
  const subtotal = bd?.subtotal ?? 0;
  const wastage = total - subtotal;
  const share = (v: number) => (total > 0 ? v / total : 0);

  /* ----- edits ----- */
  const setQty = (r: LineRow, qty: number) =>
    withUndo(
      () => useAdminStore.getState().setRecipeLine(product.id, r.ing.id, qty, r.optionKey ?? undefined, SILENT),
      qty === 0 ? `${r.ing.name} removed from ${product.name}` : `${product.name}: ${r.ing.name} ${qtyText(r.qty, r.ing.unit)} → ${qtyText(qty, r.ing.unit)}`,
      "Food cost and margin updated",
    );

  /* ----- summary figures for the chosen configuration ----- */
  const fcPct = price > 0 && bd ? total / price : null;
  const target = row.target;
  const st = costStatus(fcPct, target);
  const margin = price - total;
  const parts = (() => {
    if (!bd) return [];
    const by = new Map<string, number>();
    for (const l of bd.lines) by.set(l.name, (by.get(l.name) ?? 0) + l.qty * l.unitCost);
    const sorted = [...by.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 4).map(([k, v]) => ({ key: k, label: k, value: v }));
    const rest = sorted.slice(4).reduce((s, [, v]) => s + v, 0) + Math.max(0, bd.total - bd.subtotal);
    return rest > 0.005 ? [...top, { key: "other", label: "Other + wastage", value: rest }] : top;
  })();

  const optionCosts = useMemo(() => {
    if (!defBd) return [];
    const base = defBd.total;
    const def = defaultSelections(product);
    const out: { key: string; name: string; cost: number; price: number }[] = [];
    for (const g of product.optionGroups)
      for (const o of g.options) {
        if ((def[g.id] ?? []).includes(o.id)) continue;
        const s2: Selections = { ...def, [g.id]: g.type === "single" ? [o.id] : [...(def[g.id] ?? []), o.id] };
        const t = ctx.cost.breakdown(product.id, s2)?.total ?? base;
        out.push({ key: `${g.id}:${o.id}`, name: o.name, cost: t - base, price: item.optionDeltas[`${g.id}:${o.id}`] ?? o.priceDelta });
      }
    return out;
  }, [ctx.cost, defBd, product, item.optionDeltas]);

  const usedIn = recipes.filter((r) => (r.components ?? []).some((c) => c.productId === product.id)).map((r) => ctx.catalog.find((c) => c.product.id === r.productId)).filter((c): c is NonNullable<typeof c> => !!c);
  const recipeHref = (id: string) => `/admin/recipes/${id}${fullSearch}`;

  const header = (
    <div className="flex items-start gap-4">
      <ProductImage item={guestProductOf(item)} radius="xs" size={56} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <VegMark veg={product.veg} />
          <h2 className="text-title-3 text-fg">{product.name}</h2>
          {item.createdInAdmin && <NewBadge />}
          <ClassBadge cls={row.cls} />
        </div>
        <p className="mt-1 text-label font-medium text-fg-2">
          {row.categoryLabel} · Price {F.inr(item.price)} before 5% GST · prep {item.prepMinutes} min
        </p>
      </div>
      <Link to={`/admin/menu${search}${search ? "&" : "?"}mn.item=${product.id}`} className={btnLink}>
        <UtensilsCrossed size={16} strokeWidth={1.75} aria-hidden />
        Open in Menu
      </Link>
    </div>
  );

  if (!recipe || (!recipe.base.length && !(recipe.components ?? []).length && !Object.keys(recipe.optionCosts).length)) {
    return (
      <Panel title={<span className="sr-only">Recipe</span>} className="min-h-[32rem]">
        {header}
        <div className="mt-6 rounded-sm border border-dashed border-hairline">
          <EmptyState size="panel" icon={ChefHat} title="No recipe yet" body={`Add ingredients to see food cost and margin for ${product.name}. Until then it is left out of cost and margin totals.`} />
          <div className="flex flex-wrap items-center justify-center gap-3 px-6 pb-6">
            <CopyRecipe productId={product.id} />
          </div>
        </div>
        <AddLine productId={product.id} productName={product.name} existing={[]} optionTargets={[]} ingredients={ingredients} className="mt-5" />
      </Panel>
    );
  }

  return (
    <Panel title={<span className="sr-only">Recipe for {product.name}</span>} bodyClassName="mt-0">
      {header}

      {product.optionGroups.length > 0 && (
        <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-sm bg-surface-muted px-4 py-3">
          {product.optionGroups.map((g) =>
            g.type === "single" ? (
              <Segmented key={g.id} size="sm" label={g.name} value={(sel[g.id] ?? [])[0] ?? g.options[0].id} onChange={(v) => setSel((s) => ({ ...s, [g.id]: [v] }))} options={g.options.map((o) => ({ value: o.id, label: o.name }))} />
            ) : (
              <div key={g.id}>
                <p className="mb-1 text-label text-fg">{g.name}</p>
                <div className="flex flex-wrap gap-1.5">
                  {g.options.map((o) => {
                    const on = (sel[g.id] ?? []).includes(o.id);
                    return (
                      <ToggleChip key={o.id} pressed={on} onClick={() => setSel((s) => ({ ...s, [g.id]: on ? (s[g.id] ?? []).filter((x) => x !== o.id) : [...(s[g.id] ?? []), o.id] }))}>
                        {o.name}
                      </ToggleChip>
                    );
                  })}
                </div>
              </div>
            ),
          )}
          <p className="ml-auto self-center text-label font-medium text-fg-2">
            Costing <span className="text-fg">{describeSelections(product, sel) || "default"}</span> · {F.inr(price)}
            {!isDefault && (
              <button type="button" onClick={() => setSel(defaultSelections(product))} className="ml-2 rounded-full px-2 py-0.5 text-label text-fg underline-offset-2 hover:bg-tonal hover:underline">
                Reset
              </button>
            )}
          </p>
        </div>
      )}

      {/* ----- lines ----- */}
      <div className="mt-5 overflow-hidden rounded-sm border border-hairline">
        <table className="w-full text-body">
          <caption className="sr-only">Ingredients of {product.name}</caption>
          <thead>
            <tr className="border-b border-hairline bg-surface text-left text-overline text-fg-2">
              <th scope="col" className="py-2.5 pr-2 pl-4">Ingredient</th>
              <th scope="col" className="w-28 px-2 text-right">Qty</th>
              <th scope="col" className="w-36 px-2 text-right">Unit cost</th>
              <th scope="col" className="w-24 px-2 text-right">Line cost</th>
              <th scope="col" className="w-32 px-2 text-right">Share</th>
              <th scope="col" className="w-12 pr-2"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {own.length > 0 && <GroupRow label={(recipe.components ?? []).length ? "Own lines" : "Base"} total={own.reduce((s, r) => s + r.cost, 0)} />}
            {own.map((r) => (
              <Line key={r.key} r={r} share={share(r.cost)} onQty={(q) => setQty(r, q)} onCost={(v) => editIngredientCost(r.ing, v, ctx.cost.usedIn(r.ing.id), isCombo)} />
            ))}
            {optionLines.map((g) => (
              <OptionGroupRows key={g.key} g={g} share={share} onQty={setQty} onCost={(r, v) => editIngredientCost(r.ing, v, ctx.cost.usedIn(r.ing.id), isCombo)} />
            ))}
            {components.map((c, ci) => (
              <ComponentRows key={`${c.id}-${ci}`} c={c} href={recipeHref(c.id)} share={share} onCost={(r, v) => editIngredientCost(r.ing, v, ctx.cost.usedIn(r.ing.id), isCombo)} />
            ))}
            <tr className="border-t border-hairline">
              <td className="py-2.5 pr-2 pl-4 text-fg">
                Wastage
                <span className="ml-1.5 text-caption text-fg-2">{(recipe.components ?? []).length ? "own lines; components carry theirs" : "on every line"}</span>
              </td>
              <td className="px-2 text-right">
                <InlineEdit
                  value={Math.round(recipe.wastagePct * 1000) / 10}
                  label={`Wastage for ${product.name}`}
                  suffix="%"
                  min={0}
                  max={30}
                  decimals={1}
                  inputWidth="6rem"
                  format={(v) => `${v}%`}
                  onCommit={(v) =>
                    void withUndo(() => useAdminStore.getState().setWastage(product.id, Number(v) / 100, SILENT), `${product.name} wastage ${F.pct(recipe.wastagePct, 1)} → ${Number(v)}%`, "Food cost and margin updated")
                  }
                />
              </td>
              <td />
              <td className="px-2 text-right tnum text-fg">{F.inr2(wastage)}</td>
              <td className="px-2"><ShareBar v={share(wastage)} /></td>
              <td />
            </tr>
          </tbody>
          <tfoot>
            <tr className="border-t border-hairline bg-surface-muted">
              <th scope="row" className="py-2.5 pr-2 pl-4 text-left font-semibold text-fg">Food cost{!isDefault && <span className="ml-1.5 text-caption font-medium text-fg-2">{describeSelections(product, sel)}</span>}</th>
              <td />
              <td />
              <td className="px-2 text-right font-semibold tnum text-fg">{F.inr2(total)}</td>
              <td className="px-2 text-right text-caption text-fg-2 tnum">100%</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <AddLine
        productId={product.id}
        productName={product.name}
        existing={recipe.base.map((l) => l.ingredientId)}
        optionTargets={(product.optionGroups ?? []).flatMap((g) => (sel[g.id] ?? []).map((o) => ({ key: `${g.id}:${o}`, name: g.options.find((x) => x.id === o)?.name ?? o, existing: (recipe.optionCosts[`${g.id}:${o}`] ?? []).map((l) => l.ingredientId) })))}
        ingredients={ingredients}
        className="mt-3"
      />

      {/* ----- summary ----- */}
      <div className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-sm border border-hairline bg-hairline">
        <Figure label={isDefault ? "Food cost" : `Food cost · ${describeSelections(product, sel)}`} value={F.inr2(total)} sub={`${F.inr2(subtotal)} ingredients + ${F.inr2(wastage)} wastage`} />
        <div className="bg-surface px-4 py-3">
          <p className="text-label text-fg-2">Food cost %</p>
          <p className="mt-0.5 flex items-baseline gap-2">
            <span className="adm-figure-sm text-fg">{fcPct == null ? F.DASH : F.pct(fcPct, 1)}</span>
            <span className={cn("text-caption", st === "ok" ? "text-fg-2" : st === "danger" ? "text-danger" : "text-fg")}>{st === "ok" ? `target ≤ ${F.pct(target, 0)}` : `${F.pp((fcPct ?? 0) - target)} over ${F.pct(target, 0)} target`}</span>
          </p>
          {fcPct != null && <Bullet value={fcPct} target={target} format={(v) => F.pct(v, 1)} direction="down" max={Math.max(target * 1.6, fcPct * 1.1)} className="mt-2" label={`Food cost ${F.pct(fcPct, 1)} against a target of ${F.pct(target, 0)}`} />}
        </div>
        <Figure label="Margin per unit" value={F.inr2(margin)} sub={`${F.pct(price > 0 ? margin / price : 0, 1)} of ${F.inr(price)}`} tone={margin < 0 ? "danger" : undefined} />
      </div>

      {parts.length > 1 && (
        <div className="mt-5">
          <p className="mb-2 text-label text-fg-2">Where the cost goes</p>
          <div className="adm-plot-well px-3 py-2.5">
            <SegmentedBar parts={parts} variant="thin" legend format={(v) => F.inr2(v)} ariaLabel={`Cost of ${product.name} by ingredient`} />
          </div>
        </div>
      )}

      {optionCosts.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-label text-fg-2">Option costs against their price</p>
          <ul className="flex flex-wrap gap-2">
            {optionCosts.map((o) => {
              const gain = o.price - o.cost;
              return (
                <li key={o.key} className="inline-flex items-center gap-2 rounded-full border border-hairline px-3 py-1 text-label">
                  <span className="text-fg">{o.name}</span>
                  <span className="tnum text-fg-2">
                    cost {F.inr2(o.cost, { signed: true })} · price {F.inr(o.price, { signed: true })}
                  </span>
                  <span className={cn("tnum font-semibold", gain < 0 ? "text-danger" : "text-fg")}>{gain >= 0 ? "+" : F.MINUS}{F.inr2(Math.abs(gain))} margin</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="mt-5 text-label text-fg-2">
        {usedIn.length ? (
          <>
            Used in{" "}
            {usedIn.map((c, i) => (
              <span key={c.product.id}>
                {i > 0 && ", "}
                <Link to={recipeHref(c.product.id)} className="font-semibold text-fg underline-offset-2 hover:underline">
                  {c.product.name}
                </Link>
              </span>
            ))}
            : a change here reaches {usedIn.length === 1 ? "that combo" : "those combos"} too.
          </>
        ) : (
          "Not used as a component of any combo."
        )}
      </p>
    </Panel>
  );
}

const btnLink = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-hairline px-4 text-label whitespace-nowrap text-fg hover:bg-tonal";

function Figure({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "danger" }) {
  return (
    <div className="min-w-0 bg-surface px-4 py-3">
      <p className="truncate text-label text-fg-2">{label}</p>
      <p className={cn("adm-figure-sm mt-0.5", tone === "danger" ? "text-danger" : "text-fg")}>{value}</p>
      {sub && <p className="mt-1 truncate text-caption text-fg-2">{sub}</p>}
    </div>
  );
}

function ShareBar({ v }: { v: number }) {
  const w = Math.max(0, Math.min(1, v));
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="text-caption tnum text-fg-2">{F.pct(v, 0)}</span>
      <span aria-hidden className="h-1 w-14 overflow-hidden rounded-full bg-tonal">
        <span className="block h-full rounded-full bg-viz-1" style={{ width: `${w * 100}%` }} />
      </span>
    </span>
  );
}

function GroupRow({ label, total, href, sub }: { label: string; total: number; href?: string; sub?: string }) {
  return (
    <tr className="border-t border-hairline first:border-t-0">
      <td colSpan={6} className="bg-surface-muted py-1.5 pr-2 pl-4">
        <span className="flex items-center gap-2 text-caption font-semibold text-fg-2">
          {href ? (
            <Link to={href} className="inline-flex items-center gap-1 text-fg underline-offset-2 hover:underline">
              {label}
              <ExternalLink size={12} strokeWidth={1.75} aria-hidden />
            </Link>
          ) : (
            <span className="text-fg">{label}</span>
          )}
          {sub && <span>{sub}</span>}
          <span className="ml-auto tnum">{F.inr2(total)}</span>
        </span>
      </td>
    </tr>
  );
}

function Line({ r, share, onQty, onCost, indent }: { r: LineRow; share: number; onQty?: (q: number) => void; onCost: (v: number) => void; indent?: boolean }) {
  const editable = r.optionKey !== null && onQty;
  const isDelta = typeof r.optionKey === "string";
  return (
    <tr className="group border-t border-hairline hover:bg-tonal">
      <td className={cn("py-2 pr-2", indent ? "pl-7" : "pl-4")}>
        <span className="text-fg">{r.ing.name}</span>
        <span className="ml-1.5 text-caption text-fg-2">{r.ing.supplier}</span>
      </td>
      <td className="px-2 text-right">
        {editable ? (
          <InlineEdit
            value={r.qty}
            label={`Quantity of ${r.ing.name}`}
            suffix={r.ing.unit === "each" ? "×" : r.ing.unit}
            min={isDelta ? -5000 : 0.01}
            max={5000}
            decimals={2}
            inputWidth="7rem"
            format={(v) => qtyText(Number(v), r.ing.unit)}
            validate={(v) => (Number(v) === 0 ? "Use remove to take it out" : null)}
            onCommit={(v) => onQty!(Number(v))}
          />
        ) : (
          <span className="tnum text-fg-2">{qtyText(r.qty, r.ing.unit)}</span>
        )}
      </td>
      <td className="px-2 text-right">
        <InlineEdit
          value={r.ing.unitCost}
          label={`Unit cost of ${r.ing.name}`}
          prefix="₹"
          suffix={r.ing.unit === "each" ? "" : `/${r.ing.unit}`}
          min={0.001}
          max={9999}
          decimals={3}
          inputWidth="8rem"
          format={(v) => unitCostText(Number(v), r.ing.unit)}
          onCommit={(v) => onCost(Number(v))}
        />
      </td>
      <td className={cn("px-2 text-right tnum", r.cost < 0 ? "text-fg-2" : "text-fg")}>{F.inr2(r.cost)}</td>
      <td className="px-2">{r.cost > 0 ? <ShareBar v={share} /> : <span className="block text-right text-caption text-fg-2">swap</span>}</td>
      <td className="pr-2 text-right">
        {editable && (
          <IconBtn icon={Trash2} label={`Remove ${r.ing.name}`} size="sm" className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => onQty!(0)} />
        )}
      </td>
    </tr>
  );
}

function OptionGroupRows({ g, share, onQty, onCost }: { g: { name: string; key: string; rows: LineRow[] }; share: (v: number) => number; onQty: (r: LineRow, q: number) => void; onCost: (r: LineRow, v: number) => void }) {
  const t = g.rows.reduce((s, r) => s + r.cost, 0);
  return (
    <>
      <GroupRow label={`${g.name} (option)`} sub="lines added when chosen" total={t} />
      {g.rows.map((r) => (
        <Line key={r.key} r={r} share={share(r.cost)} indent onQty={(q) => onQty(r, q)} onCost={(v) => onCost(r, v)} />
      ))}
    </>
  );
}

function ComponentRows({ c, href, share, onCost }: { c: { name: string; hint?: string; rows: LineRow[]; total: number }; href: string; share: (v: number) => number; onCost: (r: LineRow, v: number) => void }) {
  return (
    <>
      <GroupRow label={`${c.name}${c.hint ? ` (${c.hint})` : ""}`} sub="component recipe · edit it there" href={href} total={c.total} />
      {c.rows.map((r) => (
        <Line key={r.key} r={r} share={share(r.cost)} indent onCost={(v) => onCost(r, v)} />
      ))}
    </>
  );
}

/* ----- add a line ----- */

export function AddLine({
  productId,
  productName,
  existing,
  optionTargets,
  ingredients,
  className,
}: {
  productId: string;
  productName: string;
  existing: string[];
  optionTargets: { key: string; name: string; existing: string[] }[];
  ingredients: Ingredient[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [ing, setIng] = useState<string | null>(null);
  const [qty, setQty] = useState<number | null>(null);
  const [target, setTarget] = useState<string>("base");
  const [tried, setTried] = useState(false);
  const taken = target === "base" ? existing : (optionTargets.find((t) => t.key === target)?.existing ?? []);
  const chosen = ingredients.find((i) => i.id === ing);
  const ingErr = tried && !ing ? "Choose an ingredient" : ing && taken.includes(ing) ? "Already in this list: edit its quantity instead" : null;
  const qtyErr = tried && (qty == null || qty === 0) ? "Enter a quantity" : qty != null && target === "base" && qty < 0 ? "Base quantities can't be negative" : null;

  if (!open)
    return (
      <div className={className}>
        <Btn variant="text" icon={Plus} onClick={() => setOpen(true)}>
          Add ingredient
        </Btn>
      </div>
    );

  const add = () => {
    setTried(true);
    if (!ing || qty == null || qty === 0 || taken.includes(ing) || (target === "base" && qty < 0)) return;
    const optionKey = target === "base" ? undefined : target;
    const i = chosen!;
    withUndo(() => useAdminStore.getState().setRecipeLine(productId, i.id, qty, optionKey, SILENT), `${i.name} added to ${productName}${optionKey ? ` (${optionTargets.find((t) => t.key === optionKey)?.name})` : ""}`, `${qtyText(qty, i.unit)} at ${unitCostText(i.unitCost, i.unit)} · food cost updated`);
    setIng(null);
    setQty(null);
    setTried(false);
  };

  return (
    <div className={cn("rounded-sm border border-hairline p-4", className)} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setOpen(false))}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0">
          <p className="mb-1 text-label text-fg">Ingredient</p>
          <Combobox
            label="Ingredient"
            showLabel={false}
            value={ing}
            onChange={setIng}
            placeholder="Choose from the library"
            searchPlaceholder="Search ingredients"
            className="w-64"
            groups={[{ label: "Ingredient library", options: ingredients.map((i) => ({ value: i.id, label: i.name, secondary: `${unitCostText(i.unitCost, i.unit)} · ${i.supplier}`, disabled: taken.includes(i.id), reason: taken.includes(i.id) ? "Already in this list" : undefined })) }]}
          />
          {ingErr && (
            <p role="alert" className="mt-1 text-caption text-danger">
              {ingErr}
            </p>
          )}
        </div>
        <NumberField label="Quantity" value={qty} onChange={setQty} suffix={chosen ? (chosen.unit === "each" ? "×" : chosen.unit) : undefined} min={target === "base" ? 0 : -5000} max={5000} decimals={2} error={qtyErr} className="w-36" onEnter={add} />
        {optionTargets.length > 0 && <Segmented label="Add to" value={target} onChange={setTarget} options={[{ value: "base", label: "Base" }, ...optionTargets.map((t) => ({ value: t.key, label: t.name }))]} />}
        <div className="flex items-center gap-2 pt-6">
          <Btn variant="primary" onClick={add}>
            Add
          </Btn>
          <Btn variant="text" onClick={() => setOpen(false)}>
            Done
          </Btn>
        </div>
      </div>
      {chosen && qty != null && qty !== 0 && <p className="mt-2 text-caption text-fg-2">Adds {F.inr2(qty * chosen.unitCost)} before wastage.</p>}
    </div>
  );
}

function CopyRecipe({ productId }: { productId: string }) {
  const { ctx } = useAdminData();
  const recipes = useAdminStore((s) => s.recipes);
  const [from, setFrom] = useState<string>("");
  const options = recipes
    .filter((r) => r.productId !== productId && (r.base.length || (r.components ?? []).length))
    .map((r) => ({ value: r.productId, label: ctx.catalog.find((c) => c.product.id === r.productId)?.product.name ?? r.productId }));
  const copy = () => {
    const src = recipes.find((r) => r.productId === from);
    if (!src) return;
    const name = ctx.catalog.find((c) => c.product.id === productId)?.product.name ?? productId;
    const next: Recipe = { ...structuredClone(src), productId, optionCosts: {} };
    withUndo(() => useAdminStore.getState().setRecipe(next, SILENT), `${name}: recipe copied from ${options.find((o) => o.value === from)?.label}`, "Adjust quantities to fit; option lines were not copied");
  };
  return (
    <div className="flex items-end gap-2">
      <Select<string> label="Start from" value={from} onChange={setFrom} options={[{ value: "", label: "Choose an item" }, ...options]} />
      <Tooltip content={from ? "Copies the base lines and components" : "Pick an item to copy from"}>
        <Btn icon={CopyPlus} disabled={!from} onClick={copy}>
          Copy recipe
        </Btn>
      </Tooltip>
    </div>
  );
}

export type { RecipeLine };
