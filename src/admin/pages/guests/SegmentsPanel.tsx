/* Guest segments (plan §4.5): five behavioural segments plus everyone else, each active guest in exactly
   one (first matching rule wins), so guests and sales shares add up to the period's totals. Lapsed
   guests sit outside the active total. No guest names: segments only. Row click → the segment's
   closest view in Explore, with the global filters carried. */
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { DataTable, Panel, type Column } from "../../ui";
import * as F from "../../metrics/format";
import { useAdminData } from "../../metrics/hooks";
import type { GlobalParams } from "../../state/filters";
import { useAdminHref } from "../overview/common/links";
import { useSegments, type SegmentKey, type SegmentRow } from "./model";
import { useWalkupEmpty } from "./shared";

const EXPLORE: Record<SegmentKey, { local: Record<string, string>; global?: Partial<GlobalParams>; hint: string }> = {
  preorder: { local: { "ex.mode": "break", "ex.y": "preorder_share", "ex.by": "tier" }, hint: "Interval pre-order share by tier" },
  seat: { local: { "ex.mode": "break", "ex.y": "net_sales", "ex.by": "item" }, global: { ch: ["app-seat"] }, hint: "Seat-delivery sales by item" },
  family: { local: { "ex.mode": "break", "ex.y": "combo_share", "ex.by": "dayPart" }, hint: "Combo share by day-part" },
  solo: { local: { "ex.mode": "break", "ex.y": "items_per_order", "ex.by": "dayPart" }, hint: "Items per order by day-part" },
  rest: { local: { "ex.mode": "break", "ex.y": "aov", "ex.by": "tier" }, hint: "AOV by tier" },
  lapsed: { local: { "ex.mode": "trend", "ex.m": "repeat_rate,new_guests" }, hint: "Repeat rate and new guests over time" },
};

export function SegmentsPanel() {
  const href = useAdminHref();
  const navigate = useNavigate();
  const walkup = useWalkupEmpty();
  const rows = useSegments();
  const { ds, filters } = useAdminData();
  const endIsToday = filters.to >= ds.today;
  const act = rows.filter((r) => r.key !== "lapsed");
  const lapsed = rows.find((r) => r.key === "lapsed")!;
  const activeN = act.reduce((a, r) => a + r.guests, 0);
  const named = act.filter((r) => r.key !== "rest" && r.guests > 0);
  const bestValue = [...named].sort((a, b) => (b.salesShare ?? 0) / Math.max(1e-9, b.guestShare ?? 1) - (a.salesShare ?? 0) / Math.max(1e-9, a.guestShare ?? 1))[0];
  const takeaway = !activeN
    ? "No signed-in guests ordered in this range"
    : `${bestValue ? `${bestValue.label} are ${F.pct(bestValue.guestShare ?? 0, 0)} of active guests but bring ${F.pct(bestValue.salesShare ?? 0, 0)} of app sales` : `${F.count(activeN)} active guests`}${lapsed.guests ? `; ${F.count(lapsed.guests)} guests have lapsed 30 days or more` : ""}`;
  const allOrders = act.reduce((a, r) => a + r.orders, 0);
  const allNet = act.reduce((a, r) => a + r.net, 0);

  const cols: Column<SegmentRow>[] = [
    {
      key: "segment",
      header: "Segment",
      sticky: true,
      width: "14rem",
      value: (r) => r.label,
      render: (r) => (
        <span className="block min-w-0 py-0.5">
          <span className="block text-label text-fg">{r.label}</span>
          <span className="block text-caption text-pretty text-fg-2">{r.rule}</span>
        </span>
      ),
      total: "All active guests",
      csv: (r) => r.label,
    },
    { key: "guests", header: "Guests", numeric: true, value: (r) => r.guests, format: (v) => F.count(Number(v)), total: F.count(activeN) },
    { key: "gshare", header: "Share", headerTitle: "Share of the range's active guests", numeric: true, value: (r) => r.guestShare, format: (v) => F.pct(Number(v), 0), total: activeN ? "100%" : F.DASH },
    { key: "aov", header: "AOV", unit: "₹", headerTitle: "Average order value (lapsed: over their last active months)", numeric: true, value: (r) => r.aov, format: (v) => F.inr(Number(v)), total: allOrders ? F.inr(allNet / allOrders) : F.DASH },
    { key: "visits", header: "Visits", headerTitle: "Order days per guest in the range (lapsed: in the 60 days before)", numeric: true, value: (r) => r.visits, format: (v) => F.dec1(Number(v)), total: activeN ? F.dec1(act.reduce((a, r) => a + (r.visits ?? 0) * r.guests, 0) / activeN) : F.DASH },
    { key: "sshare", header: "Of sales", headerTitle: "Share of app net sales in the range", numeric: true, value: (r) => r.salesShare, format: (v) => F.pct(Number(v), 0), total: allNet ? "100%" : F.DASH },
    { key: "since", header: "Last order", headerTitle: "Median days from a guest's last order to the end of the range", numeric: true, value: (r) => r.sinceLast, format: (v) => (Number(v) === 0 ? (endIsToday ? "Today" : "Last day") : `${F.count(Number(v))} d ago`) },
    {
      key: "fav",
      header: "Favourite item",
      headerTitle: "Most-bought item by units, with its share of the segment's units",
      width: "12rem",
      value: (r) => r.favourite,
      render: (r) =>
        r.favourite ? (
          <span className="flex items-center gap-2">
            <span className="block min-w-0 flex-1 whitespace-normal">
              <span className="block text-label text-fg">{r.favourite}</span>
              {r.favouriteShare != null && <span className="block text-caption text-fg-2 tnum">{F.pct(r.favouriteShare, 0)} of units</span>}
            </span>
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-3" />
          </span>
        ) : (
          <span className="text-fg-3">{F.DASH}</span>
        ),
    },
  ];

  return (
    <Panel
      span={12}
      id="guests-segments"
      title="Guest segments"
      takeaway={takeaway}
      sources={["APP"]}
      flush
      bodyHeight={340}
      {...walkup}
    >
      <DataTable<SegmentRow>
        label="Guest segments"
        rows={rows}
        columns={cols}
        rowKey={(r) => r.key}
        tools={false}
        totalRow
        onRowClick={(r) => navigate(href("/admin/explore", EXPLORE[r.key].local, EXPLORE[r.key].global))}
      />
      <p className="border-t border-hairline px-(--adm-card-pad) py-3 text-caption text-fg-2">{`Each active guest sits in the first segment whose rule fits, so guests and app sales add up to the totals. Lapsed guests didn't order in the 30 days to the range end, so they sit outside the total; their AOV and visits cover the 60 days before. Click a segment to open its closest view in Explore (${EXPLORE.seat.hint.toLowerCase()}, and so on).`}</p>
    </Panel>
  );
}
