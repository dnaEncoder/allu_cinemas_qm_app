/* Items (12), plan §4.2 row 3: every item on the menu with units, sales and its share, the basket it
   rides in, its usual companion, margin at today's menu, the change against the compare period and its
   menu-engineering class. Category chips (sl.cat) cross-filter with the Categories bars; a row opens
   the item drawer (sl.item). Unavailable items carry a tag and their estimated stock-out loss. */
import { useMemo } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/cn";
import { ProductImage } from "@/components/ui/ProductImage";
import { VegMark } from "@/components/ui/VegMark";
import type { Product } from "@/types";
import { Badge, DataTable, Panel, type Column } from "../../ui";
import { CATEGORY_IDS, CATEGORY_LABEL } from "../../data/entities";
import type { CatalogItem } from "../../data/types";
import { useAdminData } from "../../metrics/hooks";
import { meClassLabel, type MeClass } from "../../metrics/registry";
import type { Delta } from "../../metrics/types";
import * as F from "../../metrics/format";
import { categoryWord, periodPhrase, relWord, useBasket, useSplit } from "./model";

interface ItemRow {
  id: string;
  it: CatalogItem;
  name: string;
  cat: string;
  units: number;
  net: number;
  netDelta: Delta | null;
  mix: number | null;
  aovWith: number | null;
  partner: string | null;
  partnerShare: number;
  margin: number | null;
  cls: MeClass | null;
  loss: number | null;
}

/** Category names short enough for a narrow column (full name in the title). */
const catShort = (c: string) => (c === "snacks" ? "Snacks" : (CATEGORY_LABEL[c as keyof typeof CATEGORY_LABEL] ?? c));

/** The catalog row as the guest app sees it (admin photo and availability), for the thumbnail. */
function productOf(it: CatalogItem): Product {
  return { ...it.product, basePrice: it.price, available: it.available && !it.archived, image: it.photoUrl ?? it.product.image, imageAlt: it.product.imageAlt ?? it.product.name };
}

function ClassChip({ cls }: { cls: MeClass | null }) {
  if (!cls) return <span className="text-label text-fg-3">{F.DASH}</span>;
  return (
    <Badge tone={cls === "Star" ? "accent" : cls === "Dog" ? "outline" : "neutral"} title={CLASS_HINT[cls]}>
      {cls === "Star" && <Star size={16} strokeWidth={1.75} aria-hidden className="-ml-0.5" />}
      {cls}
    </Badge>
  );
}
const CLASS_HINT: Record<MeClass, string> = {
  Star: "Popular and high margin: feature it",
  Plowhorse: "Popular, lower margin: look at price or recipe",
  Puzzle: "High margin, less popular: promote it",
  Dog: "Neither: fix or drop",
};

function CategoryChips({ value, onChange, counts }: { value: string | null; onChange: (v: string | null) => void; counts: Record<string, number> }) {
  const opts: { id: string | null; label: string }[] = [{ id: null, label: "All" }, ...CATEGORY_IDS.map((c) => ({ id: c, label: CATEGORY_LABEL[c] }))];
  return (
    <div role="group" aria-label="Filter by category" className="flex flex-wrap items-center gap-1.5">
      {opts.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id ?? "all"}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-label whitespace-nowrap transition-colors duration-(--dur-quick)",
              on ? "bg-primary text-on-primary" : "bg-tonal text-fg hover:bg-tonal-strong",
            )}
          >
            {o.label}
            {o.id && <span className={cn("text-caption tnum", on ? "text-on-primary" : "text-fg-2")}>{counts[o.id] ?? 0}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function ItemsPanel({ category, onCategory, activeId, onOpen }: { category: string | null; onCategory: (c: string | null) => void; activeId: string | null; onOpen: (id: string) => void }) {
  const d = useAdminData();
  const { ctx, compare, compareLabel } = d;
  const net = useSplit("net_sales", "item");
  const units = useSplit("units", "item");
  const mix = useSplit("mix_share", "item");
  const margin = useSplit("margin_pct", "item");
  const cls = useSplit("me_class", "item");
  const loss = useSplit("stockout_loss", "item");
  const basket = useBasket();
  const period = periodPhrase(d);

  const all = useMemo<ItemRow[]>(
    () =>
      ctx.catalog
        .map((it, idx) => {
          const id = it.product.id;
          const n = net.get(id);
          const c = cls.get(id)?.value;
          const p = basket.partner[idx];
          return {
            id,
            it,
            name: it.product.name,
            cat: it.product.category,
            units: units.get(id)?.value ?? 0,
            net: n?.value ?? 0,
            netDelta: n?.delta ?? null,
            mix: mix.get(id)?.value ?? null,
            aovWith: basket.withCount[idx] ? basket.withNet[idx] / basket.withCount[idx] : null,
            partner: p >= 0 ? (ctx.catalog[p]?.product.name ?? null) : null,
            partnerShare: basket.partnerShare[idx],
            margin: margin.get(id)?.value ?? null,
            cls: c != null ? meClassLabel(c) : null,
            loss: loss.get(id)?.value ?? null,
          };
        })
        .filter((r) => !r.it.archived || r.units > 0),
    [ctx.catalog, net, units, mix, margin, cls, loss, basket],
  );
  const counts = useMemo(() => Object.fromEntries(CATEGORY_IDS.map((c) => [c, all.filter((r) => r.cat === c).length])), [all]);
  const rows = useMemo(() => (category ? all.filter((r) => r.cat === category) : all), [all, category]);

  const takeaway = useMemo(() => {
    const sold = [...rows].filter((r) => r.net > 0).sort((a, b) => b.net - a.net);
    if (!sold.length) return category ? `No ${categoryWord(category)} sold in this range yet` : "No items sold in this range yet";
    const tot = sold.reduce((a, r) => a + r.net, 0);
    const top = sold[0];
    const scope = category ? ` of ${categoryWord(category)}` : " of sales";
    const first = `${top.name} leads at ${F.inrCompact(top.net)}, ${F.pct(top.net / tot, 0)}${scope}`;
    const movers = sold.filter((r) => r.netDelta?.abs != null && r.netDelta.rel != null && !r.netDelta.noChange && r.net >= tot * 0.02);
    if (period && movers.length) {
      const up = [...movers].sort((a, b) => (b.netDelta!.abs ?? 0) - (a.netDelta!.abs ?? 0))[0];
      const dn = [...movers].sort((a, b) => (a.netDelta!.abs ?? 0) - (b.netDelta!.abs ?? 0))[0];
      const big = Math.abs(up.netDelta!.abs!) >= Math.abs(dn.netDelta!.abs!) ? up : dn;
      return `${first}; ${big.id === top.id ? "it also" : big.name} moved most (${F.inrCompact(big.netDelta!.abs!, { signed: true })}, ${relWord(big.netDelta!.rel!)} against ${period})`;
    }
    const stars = rows.filter((r) => r.cls === "Star").length;
    return `${first}; ${stars} ${stars === 1 ? "Star" : "Stars"} on ${category ? "this shelf" : "the menu"}`;
  }, [rows, category, period]);

  const columns: Column<ItemRow>[] = [
    {
      key: "item",
      header: "Item",
      sticky: true,
      width: "13rem",
      value: (r) => r.name,
      render: (r) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <ProductImage item={productOf(r.it)} radius="xs" size={32} dimmed={!r.it.available} />
          <span className="min-w-0">
            <span className="flex min-w-0 items-center gap-1.5">
              <VegMark veg={r.it.product.veg} />
              <span className="truncate font-medium text-fg">{r.name}</span>
              {r.it.createdInAdmin && (
                <Badge tone="info" title="Created in the back office: no sales history yet">
                  New
                </Badge>
              )}
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-caption text-fg-2">
              <span className="shrink-0">{CATEGORY_LABEL[r.cat as keyof typeof CATEGORY_LABEL] ?? r.cat}</span>
              {!r.it.available ? (
                <>
                  <Badge tone="danger">Unavailable</Badge>
                  {r.loss ? <span className="truncate tnum">est. {F.inrCompact(r.loss)} lost</span> : null}
                </>
              ) : r.loss && r.loss >= 500 ? (
                <span className="truncate tnum">· stock-outs cost est. {F.inrCompact(r.loss)}</span>
              ) : null}
            </span>
          </span>
        </span>
      ),
      csv: (r) => r.name,
    },
    { key: "cat", header: "Category", defaultHidden: true, width: "6rem", value: (r) => catShort(r.cat), render: (r) => <span className="text-fg-2" title={CATEGORY_LABEL[r.cat as keyof typeof CATEGORY_LABEL]}>{catShort(r.cat)}</span>, csv: (r) => CATEGORY_LABEL[r.cat as keyof typeof CATEGORY_LABEL] ?? r.cat },
    { key: "units", header: "Units", numeric: true, width: "4.5rem", value: (r) => r.units, format: (v) => F.count(Number(v)), total: (rs) => F.count(rs.reduce((a, r) => a + r.units, 0)) },
    { key: "net", header: "Net sales", numeric: true, width: "7rem", value: (r) => r.net, format: (v) => F.inrCompact(Number(v)), inlineBar: {}, total: (rs) => F.inrCompact(rs.reduce((a, r) => a + r.net, 0)) },
    { key: "mix", header: "Mix", headerTitle: "Share of all net sales", numeric: true, width: "4rem", value: (r) => r.mix, format: (v) => F.pct(Number(v), 1), total: (rs) => F.pct(rs.reduce((a, r) => a + (r.mix ?? 0), 0), 1) },
    { key: "aov", header: "AOV with it", headerTitle: "Average net value of the orders that contain this item", numeric: true, width: "5.5rem", value: (r) => r.aovWith, format: (v) => F.inr(Number(v)) },
    {
      key: "partner",
      header: "Bought with",
      headerTitle: "The item most often in the same order, and the share of this item's orders that carried it",
      width: "9rem",
      value: (r) => r.partner,
      render: (r) =>
        r.partner ? (
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="truncate text-fg">{r.partner}</span>
            <span className="shrink-0 text-caption text-fg-2 tnum">{F.pct(r.partnerShare, 0)}</span>
          </span>
        ) : (
          <span className="text-fg-3">—</span>
        ),
      csv: (r) => (r.partner ? `${r.partner} (${F.pct(r.partnerShare, 0)})` : ""),
    },
    { key: "margin", header: "Margin", headerTitle: "Unit margin at today's menu price and recipe", numeric: true, width: "5rem", value: (r) => r.margin, format: (v) => F.pct(Number(v), 0) },
    ...(compare
      ? [
          {
            key: "delta",
            header: "Change",
            headerTitle: `Net sales change ${compareLabel ?? ""} (the rupee change is in the CSV and the item drawer)`,
            width: "6rem",
            // Relative change keeps the column narrow; the sign and colour come from the registry delta.
            delta: (r: ItemRow) => (r.netDelta && r.netDelta.rel != null && !r.netDelta.noChange ? { ...r.netDelta, text: F.pct(r.netDelta.rel, 1, { signed: true }) } : r.netDelta),
            csv: (r: ItemRow) => r.netDelta?.text ?? "",
          } satisfies Column<ItemRow>,
        ]
      : []),
    { key: "cls", header: "Class", defaultHidden: true, headerTitle: "Menu-engineering class: popularity (70% rule) against weighted average margin", width: "6rem", value: (r) => (r.cls ? ["Star", "Plowhorse", "Puzzle", "Dog"].indexOf(r.cls) : null), render: (r) => <ClassChip cls={r.cls} />, csv: (r) => r.cls ?? "" },
  ];

  return (
    <Panel
      span={12}
      id="sl-items"
      title="Items"
      takeaway={takeaway}
      sources={["APP", "CTR", "RCP"]}
      flush
    >
      <DataTable<ItemRow>
        label="Items"
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        search={{ placeholder: "Search items" }}
        itemLabel={["item", "items"]}
        csvFilename="sales-items"
        toolbar={<CategoryChips value={category} onChange={onCategory} counts={counts} />}
        onRowClick={(r) => onOpen(r.id)}
        activeKey={activeId}
        rowDimmed={(r) => !r.it.available}
        totalRow
        defaultSort={{ key: "net", dir: "desc" }}
        empty={{ title: "No items match", body: "Try another category or clear the search.", action: { label: "Show all categories", onClick: () => onCategory(null) } }}
      />
      <p className="border-t border-hairline px-(--adm-card-pad) py-3 text-caption text-fg-2">
        Margin at today&apos;s menu prices and recipes. Bought with: the companion in the most orders, with the share of this item&apos;s orders that carried it. Click a row for the item.
      </p>
    </Panel>
  );
}
