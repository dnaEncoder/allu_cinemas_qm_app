/* /admin/inventory: the future Inventory module as a read-only preview (plan §4.12). Every figure is
   projected from the dataset's sales and the current recipes (see ./model.ts), so it agrees with
   Recipes & Costing and Sales; controls are real but inert until the module launches. */
import { useMemo } from "react";
import { ClipboardList, FilePlus2, PackageCheck, SlidersHorizontal } from "lucide-react";
import { useAdminData, useMetrics } from "../../metrics/hooks";
import { delta } from "../../metrics/compare";
import { getMetric } from "../../metrics/registry";
import * as F from "../../metrics/format";
import { useGlobalSearch } from "../../state/filters";
import { useAdminStore } from "../../state/store";
import { Banner, KpiRow, KpiTile, PanelGrid, StatusLabel } from "../../ui";
import { buildInventory, AVG_DAYS, HISTORY_DAYS } from "./model";
import { SoonBtn } from "./parts";
import { StockPanel } from "./StockPanel";
import { ReorderPanel } from "./ReorderPanel";
import { DepletionPanel } from "./DepletionPanel";
import { UsagePanel } from "./UsagePanel";
import { DeliveriesPanel } from "./DeliveriesPanel";

export default function InventoryPage() {
  const { ctx, now } = useAdminData();
  const ingredients = useAdminStore((s) => s.snapshot.ingredients);
  const inv = useMemo(() => buildInventory(ctx, ingredients), [ctx, ingredients]);
  const search = useGlobalSearch();
  const today = ctx.ds.today;

  // Stock-out loss over the same fixed 28 days the page uses, venue-wide, against the 28 before.
  const venue = { screens: [], movies: [], channels: [] };
  const [loss] = useMetrics(["stockout_loss"], { filters: { ...venue, from: today - (AVG_DAYS - 1), to: today }, noCompare: true });
  const [lossPrev] = useMetrics(["stockout_loss"], { filters: { ...venue, from: today - (2 * AVG_DAYS - 1), to: today - AVG_DAYS }, noCompare: true, noSpark: true });
  const lossDelta = delta(loss.value, lossPrev.value, getMetric("stockout_loss"));

  const t = inv.totals;
  const out = inv.rows.filter((r) => r.status === "out");
  const reorderN = inv.rows.filter((r) => r.status === "reorder").length;
  const shortest = inv.rows.filter((r) => r.dailyUse > 0 && r.status !== "out" && !r.inHouse).sort((a, b) => (a.cover ?? 0) - (b.cover ?? 0))[0];
  const due = inv.deliveries.filter((d) => d.kind === "confirmed");
  const dueSuppliers = new Set(due.map((d) => d.supplier)).size;
  const weekAgo = inv.valueSeries[inv.valueSeries.length - 8];

  return (
    <div className="space-y-(--adm-gap)">
      <Banner tone="soon" title="Inventory preview.">
        Stock levels here are projected from recipes and sales, not counted. Ordering, counts and par edits switch on when Inventory launches.
      </Banner>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-label text-fg-2">
          Projected for <span className="font-medium text-fg">{F.dateWithDay(now)}, {F.clock(now)}</span> from {AVG_DAYS} days of sales and today's recipes · {inv.rows.length} ingredients
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <SoonBtn icon={ClipboardList}>Record a count</SoonBtn>
          <SoonBtn icon={PackageCheck}>Receive delivery</SoonBtn>
          <SoonBtn icon={SlidersHorizontal}>Edit par levels</SoonBtn>
          <SoonBtn icon={FilePlus2} variant="primary">
            Create purchase order
          </SoonBtn>
        </div>
      </div>

      <KpiRow label="Stock health">
        <KpiTile
          label="Stock value"
          value={F.inrCompact(t.value)}
          secondary={weekAgo != null ? { label: "a week ago", value: F.inrCompact(weekAgo) } : undefined}
          spark={inv.valueSeries}
          estimate
          sources={["RCP", "APP", "CTR"]}
          definition={{ name: "Stock value", definition: "On-hand quantity of every ingredient at today's unit costs. Projected, not counted.", formula: "Σ on hand × unit cost" }}
        />
        <KpiTile
          label="Items below par"
          value={F.count(t.belowPar)}
          status={out.length ? <StatusLabel severity="critical" variant="chip" size="sm">{out.length} out</StatusLabel> : reorderN ? <StatusLabel severity="serious" variant="chip" size="sm">{reorderN} to reorder</StatusLabel> : undefined}
          spark={inv.belowParSeries}
          definition={{ name: "Items below par", definition: "Ingredients whose projected stock is under their par level (out of stock included).", formula: "count(on hand < par)" }}
        />
        <KpiTile
          label="Days of cover (median)"
          value={t.coverMedian == null ? F.DASH : F.days(t.coverMedian)}
          secondary={shortest ? { label: shortest.ing.name.toLowerCase(), value: `${(shortest.cover ?? 0).toFixed(1)} d` } : undefined}
          definition={{ name: "Days of cover", definition: "How long current stock lasts at the next 7 days' usual pace (weekday profile from the last 28 days).", formula: "median(on hand ÷ forward daily usage)" }}
        />
        <KpiTile
          label="Wastage (est.)"
          value={t.wastePct == null ? F.DASH : F.pct(t.wastePct, 1)}
          spark={inv.wasteSeries}
          estimate
          sources={["RCP"]}
          definition={{ name: "Wastage (est.)", definition: "Recipe wastage allowance as a share of ingredient value used, last 28 days.", formula: "Σ usage × wastage % ÷ Σ usage value" }}
        />
        <KpiTile
          label="Sales lost to stock-outs"
          value={loss.display}
          delta={lossDelta}
          period={`vs the ${AVG_DAYS} days before`}
          spark={loss.spark}
          estimate
          sources={["CTR", "APP"]}
          definition={{ name: loss.def.name, definition: loss.def.definition, formula: loss.def.formula }}
          to={`/admin/operations${search}`}
        />
        <KpiTile
          label="Deliveries due, next 2 days"
          value={F.inrCompact(due.reduce((s, d) => s + d.value, 0))}
          secondary={{ label: `lines · ${dueSuppliers} supplier${dueSuppliers === 1 ? "" : "s"}`, value: F.count(due.length) }}
          definition={{ name: "Deliveries due", definition: "Purchase orders already sent for the next two delivery days, at today's unit costs." }}
        />
      </KpiRow>

      <PanelGrid>
        <StockPanel inv={inv} />
        <ReorderPanel inv={inv} />
        <DepletionPanel inv={inv} />
        <UsagePanel inv={inv} />
        <DeliveriesPanel inv={inv} />
      </PanelGrid>

      <p className="text-caption text-fg-2">
        Preview method: on hand = a seeded opening stock + scheduled deliveries − theoretical usage (recipe quantity × units sold, wastage included), over the last {HISTORY_DAYS + AVG_DAYS} days. Recipe or ingredient-cost edits in Recipes & Costing move these figures straight away.
      </p>
    </div>
  );
}
