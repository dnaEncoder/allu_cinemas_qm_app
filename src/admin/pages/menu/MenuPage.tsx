/* /admin/menu (plan §4.8): manage items with real, working edits. Inline price, availability with
   "Back at", bulk actions, archive / restore, the item drawer (mn.item) and the New item flow (mn.new). */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, BookOpen, Eye, MoreHorizontal, PanelRight, Plus, RotateCcw, Tag, TrendingUp } from "lucide-react";
import type { ProductCategory, ProductTag } from "@/types";
import { Sparkline } from "../../charts";
import { CATEGORY_IDS, CATEGORY_LABEL } from "../../data/entities";
import * as F from "../../metrics/format";
import { useAdminData, useStaleClass } from "../../metrics/hooks";
import { RANGE_PRESETS, useGlobalParams, useGlobalSearch, usePageParam, type RangePreset } from "../../state/filters";
import { Banner, DataTable, IconBtn, Menu, NumberField, Panel, Popover, Select, type Column, type MenuItem } from "../../ui";
import { Btn, ClassBadge, CLASS_ORDER, CostMeter, ItemIdentity, SILENT, Segmented, ToggleChip, store, useItemRows, withUndo, type ItemRow } from "./common";
import { ArchiveDialog, AvailabilityControl, PriceCell } from "./cells";
import { applyPrice, archiveItem } from "./actions";
import { ItemDrawer } from "./ItemDrawer";
import { NewItemDrawer } from "./NewItemDrawer";

type ClassFilter = "all" | "Star" | "Plowhorse" | "Puzzle" | "Dog" | "new";
const TAGS: ProductTag[] = ["Bestseller", "New", "Quick"];

export default function MenuPage() {
  const { range, params } = useAdminData();
  const stale = useStaleClass();
  const [, updateGlobal] = useGlobalParams();
  const search = useGlobalSearch();
  const rows = useItemRows({ spark: true });
  const [cat, setCat] = usePageParam("mn.cat", "all");
  const [cls, setCls] = usePageParam("mn.class", "all");
  const [view, setView] = usePageParam("mn.view", "active");
  const [itemId, setItemId] = usePageParam("mn.item", "");
  const [, setNew] = usePageParam("mn.new", "");
  const [, setSp] = useSearchParams();
  const setParams = (patch: Record<string, string | null>) =>
    setSp(
      (prev) => {
        const out = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v == null) out.delete(k);
          else out.set(k, v);
        }
        return out;
      },
      { replace: true },
    );
  const [selected, setSelected] = useState<string[]>([]);
  const [archiving, setArchiving] = useState<ItemRow | null>(null);

  const days = range.to - range.from + 1;
  const active = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived);
  const base = view === "archived" ? archived : active;
  const shown = base.filter((r) => (cat === "all" || r.category === cat) && (cls === "all" || (cls === "new" ? r.cls == null : r.cls === cls)));
  const unavailable = active.filter((r) => !r.available).length;
  const newCount = active.filter((r) => r.isNew).length;
  const filtered = params.s.length + params.m.length + params.ch.length > 0;

  const open = (id: string) => setItemId(id);
  const recipeHref = (id: string) => `/admin/recipes/${id}${search}`;

  const rowMenu = (r: ItemRow): MenuItem[] =>
    r.archived
      ? [
          { key: "open", label: "Open details", icon: PanelRight, onSelect: () => open(r.id) },
          { kind: "separator", key: "s" },
          { key: "restore", label: "Restore to menu", icon: ArchiveRestore, onSelect: () => archiveItem(r, false) },
        ]
      : [
          { key: "open", label: "Open details", icon: PanelRight, onSelect: () => open(r.id) },
          { key: "recipe", label: r.hasRecipe ? "Open recipe" : "Add a recipe", icon: BookOpen, href: recipeHref(r.id) },
          { key: "whatif", label: "Try a price in What-if", icon: TrendingUp, href: `/admin/recipes${search}${search ? "&" : "?"}rc.tab=whatif&rc.items=${encodeURIComponent(`${r.id}:${r.price}`)}`, disabled: !r.units, reason: r.units ? undefined : "Needs sales to project from" },
          { key: "preview", label: "Guest app preview", icon: Eye, onSelect: () => setParams({ "mn.item": r.id, "mn.pv": "1" }) },
          ...(r.edited ? [{ key: "reset", label: `Reset price to ${F.inr(r.basePrice)}`, icon: RotateCcw, onSelect: () => applyPrice(r, r.basePrice) } as MenuItem] : []),
          { kind: "separator", key: "s" },
          { key: "archive", label: "Archive…", icon: Archive, danger: true, onSelect: () => setArchiving(r) },
        ];

  const columns: Column<ItemRow>[] = [
    {
      key: "name",
      header: "Item",
      sticky: true,
      width: "13rem",
      truncate: false,
      value: (r) => r.name,
      render: (r) => {
        const lossDay = !r.available && !r.archived && r.units ? r.contribution / days : null;
        const sub = r.archived ? "Archived" : !r.available ? (lossDay ? `Unavailable · est. ${F.inrCompact(lossDay)}/day lost` : "Unavailable") : r.isNew && !r.units ? "New · no sales yet" : undefined;
        return <ItemIdentity it={r.item} size={32} sub={sub} />;
      },
      csv: (r) => r.name,
    },
    { key: "category", header: "Category", width: "7rem", value: (r) => r.categoryLabel, defaultHidden: true },
    {
      key: "price",
      header: "Price",
      unit: "₹",
      numeric: true,
      width: "7rem",
      value: (r) => r.price,
      headerTitle: "Before 5% GST. Click a price to edit; Enter saves, Esc cancels.",
      render: (r) => (r.archived ? <span className="tnum text-fg">{F.inr(r.price)}</span> : <PriceCell row={r} />),
      csv: (r) => r.price,
    },
    {
      key: "cost",
      header: "Cost",
      unit: "₹",
      numeric: true,
      width: "5.5rem",
      value: (r) => r.cost,
      headerTitle: "Food cost of the default configuration, from its recipe",
      render: (r) =>
        r.cost == null ? (
          <a href={recipeHref(r.id)} onClick={(e) => e.stopPropagation()} className="text-label text-fg-2 underline decoration-dotted underline-offset-4 hover:text-fg">
            No recipe
          </a>
        ) : (
          <span className="tnum text-fg">{F.inr2(r.cost)}</span>
        ),
      csv: (r) => r.cost ?? "",
    },
    {
      key: "fc",
      header: "Food cost",
      unit: "%",
      width: "8rem",
      value: (r) => r.foodCostPct,
      headerTitle: "Against the category target in Settings; amber over target, red over by more than a tenth",
      render: (r) => <CostMeter pct={r.foodCostPct} target={r.target} />,
      csv: (r) => (r.foodCostPct == null ? "" : Math.round(r.foodCostPct * 1000) / 10),
    },
    { key: "margin", header: "Margin", unit: "₹", numeric: true, width: "6rem", value: (r) => r.margin, format: (v) => F.inr2(Number(v)), headerTitle: "Price minus food cost, per unit" },
    {
      key: "units",
      header: "Units",
      unit: shortRange(range.preset, days),
      numeric: true,
      width: "8rem",
      value: (r) => r.units,
      render: (r) => (
        <span className="flex items-center justify-end gap-2.5">
          <span className="tnum text-fg">{F.count(r.units)}</span>
          {r.spark.length > 1 && r.units > 0 ? <Sparkline points={r.spark} width={56} height={20} hover format={(v) => `${F.count(v)} units`} ariaLabel={`${r.name} units per day`} /> : <span className="w-14" aria-hidden />}
        </span>
      ),
    },
    {
      key: "class",
      header: "Class",
      width: "6.5rem",
      value: (r) => (r.cls ? CLASS_ORDER.indexOf(r.cls) : 9),
      headerTitle: "Menu-engineering class: popularity × margin. See Recipes › Menu engineering",
      render: (r) => (r.cls ? <ClassBadge cls={r.cls} /> : <span className="text-caption text-fg-2">Not yet</span>),
      csv: (r) => r.cls ?? "",
    },
    {
      key: "available",
      header: "Available",
      width: "6.25rem",
      value: (r) => (r.available ? 1 : 0),
      render: (r) => (r.archived ? <span className="text-caption text-fg-2">Archived</span> : <AvailabilityControl row={r} />),
      csv: (r) => (r.available ? "yes" : "no"),
    },
    {
      key: "menu",
      header: "More",
      width: "4rem",
      sortable: false,
      hideable: false,
      render: (r) => (
        <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <Menu label={`Actions for ${r.name}`} items={rowMenu(r)} trigger={(p) => <IconBtn {...p} icon={MoreHorizontal} size="sm" label={`Actions for ${r.name}`} />} />
        </span>
      ),
      csv: () => "",
    },
  ];

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Category">
        <ToggleChip pressed={cat === "all"} onClick={() => setCat(null)}>
          All
        </ToggleChip>
        {CATEGORY_IDS.map((c) => (
          <ToggleChip key={c} pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
            {CATEGORY_LABEL[c as ProductCategory]}
          </ToggleChip>
        ))}
      </div>
      <Select<ClassFilter>
        label="Class"
        value={cls as ClassFilter}
        active={cls !== "all"}
        onChange={(v) => setCls(v === "all" ? null : v)}
        options={[
          { value: "all", label: "All classes" },
          ...CLASS_ORDER.map((c) => ({ value: c as ClassFilter, label: c })),
          { value: "new", label: "No class yet" },
        ]}
      />
    </div>
  );

  return (
    <div className={`space-y-(--adm-gap) ${stale}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-fg-2" aria-live="polite">
          <span className="font-semibold text-fg">{active.length} items</span> · {active.length - unavailable} available
          {unavailable > 0 && <> · {unavailable} unavailable</>}
          {newCount > 0 && <> · {newCount} new</>}
        </p>
        <div className="flex items-center gap-2">
          <Select<RangePreset>
            label="Figures for"
            value={(range.preset ?? "28d") as RangePreset}
            onChange={(v) => updateGlobal({ r: v })}
            options={RANGE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
          />
          <Btn variant="primary" icon={Plus} onClick={() => setNew("1")}>
            New item
          </Btn>
        </div>
      </div>

      {filtered && (
        <Banner tone="info" title="Figures are filtered" action={{ label: "Show all", onClick: () => updateGlobal({ s: [], m: [], ch: [] }) }}>
          Units, cost shares and classes use the screen, movie or channel filter set on another page.
        </Banner>
      )}

      <Panel
        title={view === "archived" ? "Archived items" : "Items"}
        takeaway={takeaway(active, unavailable, days)}
        sources={["APP", "CTR", "RCP"]}
        flush
        controls={
          <Segmented
            label="Show"
            hideLabel
            size="sm"
            value={view === "archived" ? "archived" : "active"}
            onChange={(v) => {
              setView(v === "active" ? null : v);
              setSelected([]);
            }}
            options={[
              { value: "active", label: `On the menu (${active.length})` },
              { value: "archived", label: `Archived (${archived.length})`, disabled: archived.length === 0 && view !== "archived", title: archived.length ? undefined : "Nothing archived" },
            ]}
          />
        }
      >
        <DataTable<ItemRow>
          label="Menu items"
          rows={shown}
          columns={columns}
          rowKey={(r) => r.id}
          itemLabel={["item", "items"]}
          defaultSort={{ key: "units", dir: "desc" }}
          onRowClick={(r) => open(r.id)}
          activeKey={itemId || null}
          rowDimmed={(r) => !r.available || r.archived}
          selectable={view !== "archived"}
          selected={selected}
          onSelectedChange={setSelected}
          bulkActions={(keys, clear) => <BulkActions rows={rows.filter((r) => keys.includes(r.id))} clear={clear} />}
          search={{ placeholder: "Search items", match: (r, q) => `${r.name} ${r.categoryLabel} ${r.item.product.caption}`.toLowerCase().includes(q.trim().toLowerCase()) }}
          toolbar={toolbar}
          csvFilename="menu-items"
          empty={
            view === "archived"
              ? { title: "Nothing archived", body: "Archived items leave the guest app but keep their history." }
              : cat !== "all" || cls !== "all"
                ? { title: "No items match these filters", body: "Try another category or class.", action: { label: "Clear filters", onClick: () => setParams({ "mn.cat": null, "mn.class": null }) } }
                : { title: "No items", body: "Create the first one.", action: { label: "New item", onClick: () => setNew("1") } }
          }
        />
      </Panel>

      <ItemDrawer rows={rows} onArchive={setArchiving} />
      <NewItemDrawer />
      <ArchiveDialog row={archiving} onClose={() => setArchiving(null)} />
    </div>
  );
}

function shortRange(preset: string | null | undefined, days: number): string {
  if (preset === "today") return "today";
  if (preset === "yesterday") return "yesterday";
  return `${days}d`;
}

function takeaway(active: ItemRow[], unavailable: number, days: number): string {
  const over = active.filter((r) => r.foodCostPct != null && r.foodCostPct > r.target);
  const lost = active.filter((r) => !r.available).reduce((s, r) => s + r.contribution / days, 0);
  const parts: string[] = [];
  if (over.length) parts.push(over.length === 1 ? `${over[0].name} is over its food-cost target` : `${over.length} items are over their food-cost targets`);
  else parts.push("Every costed item is within its food-cost target");
  if (unavailable) parts.push(`${unavailable} unavailable${lost > 0 ? `, costing about ${F.inrCompact(lost)} of contribution a day` : ""}`);
  return parts.join("; ") + ".";
}

/* ---------------- bulk actions ---------------- */

function BulkActions({ rows, clear }: { rows: ItemRow[]; clear: () => void }) {
  const n = rows.length;
  const label = n === 1 ? rows[0].name : `${n} items`;
  const setAll = (available: boolean) => {
    const target = rows.filter((r) => r.available !== available);
    if (!target.length) return;
    withUndo(() => target.map((r) => store().setAvailable(r.id, available, SILENT)), `${target.length === 1 ? target[0].name : `${target.length} items`} marked ${available ? "available" : "unavailable"}`, available ? "Guests can order them from now" : "Guests see them as sold out");
    clear();
  };
  const addTag = (tag: ProductTag) => {
    const target = rows.filter((r) => !r.item.product.tags.includes(tag));
    if (!target.length) return;
    withUndo(() => target.map((r) => store().updateProduct(r.id, { tags: [...r.item.product.tags, tag] }, SILENT)), `"${tag}" tag added to ${target.length === 1 ? target[0].name : `${target.length} items`}`, "Shows on their cards in the guest app");
    clear();
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Btn size="sm" variant="tonal" onClick={() => setAll(true)} disabled={rows.every((r) => r.available)}>
        Set available
      </Btn>
      <Btn size="sm" variant="tonal" onClick={() => setAll(false)} disabled={rows.every((r) => !r.available)}>
        Set unavailable
      </Btn>
      <BulkPrice rows={rows} label={label} clear={clear} />
      <Menu
        label="Add tag"
        placement="bottom-start"
        items={TAGS.map((t) => ({ key: t, label: t, onSelect: () => addTag(t), disabled: rows.every((r) => r.item.product.tags.includes(t)), reason: rows.every((r) => r.item.product.tags.includes(t)) ? "All selected items have it" : undefined }))}
        trigger={(p) => (
          <Btn {...p} size="sm" variant="tonal" icon={Tag}>
            Add tag
          </Btn>
        )}
      />
    </div>
  );
}

function BulkPrice({ rows, label, clear }: { rows: ItemRow[]; label: string; clear: () => void }) {
  const [open, setOpen] = useState(false);
  const [pct, setPct] = useState<number | null>(5);
  const [round, setRound] = useState<"1" | "5" | "10">("5");
  const step = Number(round);
  const err = pct == null ? "Enter a change" : pct === 0 ? "Enter a change other than 0%" : pct < -50 || pct > 100 ? `Between ${F.MINUS}50% and +100%` : null;
  const plan = useMemo(
    () =>
      rows.map((r) => {
        const raw = r.price * (1 + (pct ?? 0) / 100);
        const next = Math.max(1, Math.min(9999, Math.round(raw / step) * step));
        return { r, next, below: r.cost != null && next <= r.cost };
      }),
    [rows, pct, step],
  );
  const changes = plan.filter((p) => p.next !== p.r.price);
  const below = plan.filter((p) => p.below);
  const apply = () => {
    if (err || !changes.length) return;
    withUndo(
      () => changes.map((p) => store().setPrice(p.r.id, p.next, SILENT)),
      `${changes.length === 1 ? changes[0].r.name : `${changes.length} prices`} ${pct! > 0 ? "raised" : "cut"} ${Math.abs(pct!)}%`,
      changes
        .slice(0, 3)
        .map((p) => `${p.r.name} ${F.inr(p.r.price)} → ${F.inr(p.next)}`)
        .join(" · ") + (changes.length > 3 ? ` · +${changes.length - 3} more` : ""),
    );
    setOpen(false);
    clear();
  };
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      label={`Change price of ${label} by a percentage`}
      placement="bottom-start"
      className="w-96 p-4"
      trigger={(p) => (
        <Btn {...p} size="sm" variant="tonal">
          Change price by %
        </Btn>
      )}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <p className="text-label font-semibold text-fg">Change price of {label}</p>
        <div className="mt-3 flex items-start gap-3">
          <NumberField label="Change" suffix="%" value={pct} onChange={setPct} min={-50} max={100} decimals={1} error={err} className="w-32" autoFocus onEnter={apply} />
          <Segmented
            label="Round to"
            value={round}
            onChange={setRound}
            options={[
              { value: "1", label: "₹1" },
              { value: "5", label: "₹5" },
              { value: "10", label: "₹10" },
            ]}
          />
        </div>
        {!err && (
          <ul className="mt-3 max-h-40 space-y-1 overflow-auto adm-scroll" aria-label="Preview">
            {plan.map((p) => (
              <li key={p.r.id} className="flex items-center justify-between gap-3 text-label">
                <span className="truncate text-fg">{p.r.name}</span>
                <span className={p.below ? "shrink-0 tnum text-danger" : "shrink-0 tnum text-fg-2"}>
                  {F.inr(p.r.price)} → <span className="font-semibold text-fg">{F.inr(p.next)}</span>
                  {p.below && " · below cost"}
                </span>
              </li>
            ))}
          </ul>
        )}
        {!err && below.length > 0 && (
          <p role="alert" className="mt-2 rounded-xs bg-danger-soft px-2.5 py-1.5 text-caption text-fg">
            {below.length === 1 ? `${below[0].r.name} would sell below food cost.` : `${below.length} items would sell below food cost.`} You can still apply it.
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Btn size="sm" variant="text" onClick={() => setOpen(false)}>
            Cancel
          </Btn>
          <Btn size="sm" variant="primary" type="submit" disabled={!!err || !changes.length}>
            Apply to {changes.length} item{changes.length === 1 ? "" : "s"}
          </Btn>
        </div>
      </form>
    </Popover>
  );
}
