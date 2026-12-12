/* Recipes tab (plan §4.11): KPI strip, the item list (sorted by food cost %, a meter per row) and the
   recipe editor; a second view is the ingredient library. */
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BookOpen, ChefHat, SearchX } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ProductCategory } from "@/types";
import { CATEGORY_IDS, CATEGORY_LABEL } from "../../data/entities";
import * as F from "../../metrics/format";
import { useMetrics } from "../../metrics/hooks";
import { usePageParam } from "../../state/filters";
import { EmptyState, KpiRow, KpiTile, PanelGrid, SearchField } from "../../ui";
import { CostMeter, MetricTile, NewBadge, Segmented, ToggleChip, costStatus, useItemRows, type ItemRow } from "../menu/common";
import { RecipeEditor } from "./RecipeEditor";
import { IngredientsLibrary } from "./IngredientsLibrary";

export function RecipesTab({ productId }: { productId?: string }) {
  const [view, setView] = usePageParam("rc.view", "recipes");
  const rows = useItemRows();
  const live = useMemo(() => rows.filter((r) => !r.archived), [rows]);
  const m = useMetrics(["food_cost_pct", "contribution", "contribution_pct", "cogs"]);
  const over = live.filter((r) => costStatus(r.foodCostPct, r.target) !== "ok" && r.foodCostPct != null);
  const noRecipe = live.filter((r) => !r.hasRecipe);

  return (
    <div className="space-y-(--adm-gap)">
      <KpiRow label="Costing health">
        <MetricTile m={m[0]} label="Food cost % (blended)" />
        <MetricTile m={m[1]} />
        <MetricTile m={m[2]} />
        <MetricTile m={m[3]} />
        <KpiTile
          label="Items over food-cost target"
          value={String(over.length)}
          status={<span className="text-label text-fg-2">of {live.length - noRecipe.length} costed items</span>}
          sources={["RCP", "CFG"]}
          definition={{ name: "Items over target", definition: "Items whose default-configuration food cost % is above their category target in Settings.", sources: ["RCP", "CFG"] }}
        />
        <KpiTile
          label="Items without a recipe"
          value={String(noRecipe.length)}
          sources={["RCP"]}
          definition={{ name: "Items without a recipe", definition: "Their units are left out of cost and margin totals until a recipe exists.", sources: ["RCP"] }}
        />
      </KpiRow>

      <div className="flex items-center justify-between gap-4">
        <Segmented
          label="View"
          hideLabel
          value={view === "ingredients" ? "ingredients" : "recipes"}
          onChange={(v) => setView(v)}
          options={[
            { value: "recipes", label: <><ChefHat size={16} strokeWidth={1.75} aria-hidden /> Recipes</> },
            { value: "ingredients", label: <><BookOpen size={16} strokeWidth={1.75} aria-hidden /> Ingredient library</> },
          ]}
        />
        <p className="text-caption text-fg-2">Margins are at today's menu and costs, applied to the quantities sold in range.</p>
      </div>

      {view === "ingredients" ? <IngredientsLibrary /> : <RecipesSplit rows={live} productId={productId} />}
    </div>
  );
}

function RecipesSplit({ rows, productId }: { rows: ItemRow[]; productId?: string }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<ProductCategory | "all">("all");
  const listRef = useRef<HTMLDivElement | null>(null);

  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        if (a.foodCostPct == null && b.foodCostPct == null) return a.name.localeCompare(b.name);
        if (a.foodCostPct == null) return 1;
        if (b.foodCostPct == null) return -1;
        return b.foodCostPct - b.target - (a.foodCostPct - a.target) || b.foodCostPct - a.foodCostPct;
      }),
    [rows],
  );
  const shown = sorted.filter((r) => (cat === "all" || r.category === cat) && (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase())));
  const unknown = productId != null && !rows.some((r) => r.id === productId);
  const selected = (productId && rows.find((r) => r.id === productId)) || (!productId ? sorted[0] : undefined);
  const open = (id: string) => navigate(`/admin/recipes/${id}${search}`);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = shown.findIndex((r) => r.id === selected?.id);
    const n = e.key === "ArrowDown" ? Math.min(shown.length - 1, i + 1) : Math.max(0, i - 1);
    if (shown[n]) {
      open(shown[n].id);
      requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-id="${shown[n].id}"]`)?.focus());
    }
  };

  return (
    <PanelGrid>
      <section aria-label="Items" className="col-span-4 flex min-w-0 flex-col rounded-md border border-hairline bg-surface shadow-raised">
        <div className="space-y-3 border-b border-hairline p-(--adm-card-pad)">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-headline text-fg">Items</h2>
            <p className="text-caption text-fg-2">by distance from target</p>
          </div>
          <SearchField value={q} onChange={setQ} label="Search items" size="sm" />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Category">
            <ToggleChip pressed={cat === "all"} onClick={() => setCat("all")}>
              All
            </ToggleChip>
            {CATEGORY_IDS.map((c) => (
              <ToggleChip key={c} pressed={cat === c} onClick={() => setCat(cat === c ? "all" : c)}>
                {CATEGORY_LABEL[c].replace("Nachos & ", "")}
              </ToggleChip>
            ))}
          </div>
        </div>
        <div ref={listRef} role="listbox" aria-label="Recipes" aria-activedescendant={selected ? `rc-item-${selected.id}` : undefined} onKeyDown={onKey} className="adm-scroll max-h-[44rem] min-h-0 flex-1 overflow-y-auto p-1.5">
          {shown.length === 0 ? (
            <EmptyState size="panel" icon={SearchX} title={`No items match “${q}”`} action={{ label: "Clear search", onClick: () => (setQ(""), setCat("all")) }} />
          ) : (
            shown.map((r) => {
              const on = r.id === selected?.id;
              return (
                <button
                  key={r.id}
                  id={`rc-item-${r.id}`}
                  data-id={r.id}
                  type="button"
                  role="option"
                  aria-selected={on}
                  tabIndex={on || (!selected && r === shown[0]) ? 0 : -1}
                  onClick={() => open(r.id)}
                  className={cn(
                    "relative flex w-full items-center gap-3 rounded-xs py-2 pr-2.5 pl-3.5 text-left transition-colors duration-(--dur-instant)",
                    on ? "bg-accent-soft" : "hover:bg-tonal",
                  )}
                >
                  {on && <span aria-hidden className="absolute inset-y-1.5 left-0 w-0.75 rounded-full bg-mark" />}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-label text-fg">{r.name}</span>
                      {r.isNew && <NewBadge className="shrink-0" />}
                    </span>
                    <span className="block truncate text-caption text-fg-2">
                      {r.categoryLabel} · {F.inr(r.price)}
                      {r.cost != null && ` · cost ${F.inr2(r.cost)}`}
                    </span>
                  </span>
                  <CostMeter pct={r.foodCostPct} target={r.target} width="w-12" className="text-label" />
                </button>
              );
            })
          )}
        </div>
      </section>
      <div className="col-span-8 min-w-0">
        {unknown ? (
          <div className="rounded-md border border-hairline bg-surface">
            <EmptyState icon={SearchX} title="Item not found" body={`There is no menu item “${productId}”. It may have been renamed or archived.`} action={{ label: "Back to recipes", onClick: () => navigate(`/admin/recipes${search}`) }} />
          </div>
        ) : selected ? (
          <RecipeEditor key={selected.id} row={selected} />
        ) : null}
      </div>
    </PanelGrid>
  );
}
