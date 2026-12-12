/* /admin/sales (plan §4.2): decompose revenue. KPI row (the same registry metrics and filters as
   Overview, so the figures agree) → over time by channel and the channel mix → categories and their
   trends → every item → spend per head by show and the basket → payments and deductions.
   Page-local URL state: sl.mode (chart mode), sl.cat (category chip; Overview links here with it),
   sl.dp (day-part; Overview links here with it), sl.item (item drawer), sl.show (show drawer). */
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { KpiRow, PanelGrid } from "../../ui";
import { useStaleClass } from "../../metrics/hooks";
import { usePageParam } from "../../state/filters";
import { ItemDrawer } from "../shared/ItemDrawer";
import { ShowDrawer } from "../shared/ShowDrawer";
import "../overview/common/metrics";
import "./metrics";
import { MetricKpi } from "../overview/common/MetricKpi";
import { useItemParam, useShowParam } from "../overview/common/drawerParams";
import { useAdminHref } from "../overview/common/links";
import { isCategory, isDayPart } from "./model";
import { ChannelMix, SalesOverTime } from "./TrendPanels";
import { Categories, CategoryTrends } from "./CategoryPanels";
import { ItemsPanel } from "./ItemsPanel";
import { BasketPanel, ShowsPanel } from "./ShowBasketPanels";
import { PaymentsPanel } from "./PaymentsPanel";

export default function SalesPage() {
  const href = useAdminHref();
  const stale = useStaleClass();
  const [catRaw, setCat] = usePageParam("sl.cat", "");
  const [dpRaw, setDp] = usePageParam("sl.dp", "");
  const category = isCategory(catRaw) ? catRaw : null;
  const dayPart = isDayPart(dpRaw) ? dpRaw : null;
  const [itemId, setItem] = useItemParam("sl.item");
  const [showIdx, setShow] = useShowParam("sl.show");

  // Arriving from Overview with a category or day-part: bring the panel that honours it into view once.
  const [landing] = useState(() => (dayPart ? "sl-shows" : category ? "sl-items" : null));
  useEffect(() => {
    if (!landing) return;
    const raf = requestAnimationFrame(() => document.getElementById(landing)?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(raf);
  }, [landing]);

  return (
    <div className={cn("space-y-(--adm-gap)", stale)}>
      <KpiRow label="Sales health">
        <MetricKpi id="net_sales" />
        <MetricKpi id="orders" />
        <MetricKpi id="aov" label="Average order value" />
        <MetricKpi id="sph" />
        <MetricKpi id="strike_rate" />
        <MetricKpi id="contribution" to={href("/admin/recipes", { "rc.tab": "matrix" })} />
      </KpiRow>
      <PanelGrid>
        <SalesOverTime />
        <ChannelMix />
        <Categories selected={category} onSelect={(c) => setCat(c)} />
        <CategoryTrends selected={category} />
        <ItemsPanel category={category} onCategory={(c) => setCat(c)} activeId={itemId} onOpen={setItem} />
        <ShowsPanel dayPart={dayPart} onDayPart={(v) => setDp(v)} onOpen={setShow} />
        <BasketPanel onOpenItem={setItem} />
        <PaymentsPanel />
      </PanelGrid>
      <ItemDrawer productId={itemId} onClose={() => setItem(null)} />
      <ShowDrawer showIdx={showIdx} onClose={() => setShow(null)} />
    </div>
  );
}
