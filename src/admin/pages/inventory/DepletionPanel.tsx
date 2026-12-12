/* Projected depletion: one ingredient at a time (units differ), 14 days of projected history then a
   7-day projection (dashed, shaded and labelled), par as a reference line and the reorder point as
   the gold target line. Confirmed deliveries are annotated; planned ones are not counted. */
import { useMemo } from "react";
import { LineChart, type LinePoint } from "../../charts";
import * as F from "../../metrics/format";
import { usePageParam } from "../../state/filters";
import { Panel, Select } from "../../ui";
import { PROJECT_DAYS, qty, type InventoryModel, type StockRow } from "./model";
import { STATUS_META } from "./status";

function defaultPick(rows: StockRow[]): StockRow | undefined {
  const used = rows.filter((r) => r.dailyUse > 0 && !r.inHouse);
  // The most interesting line: at risk this week but not already out.
  return (
    used.filter((r) => r.status === "reorder" || r.status === "low").sort((a, b) => (a.cover ?? 0) - (b.cover ?? 0))[0] ??
    used.filter((r) => r.reorderDay != null).sort((a, b) => (a.reorderDay ?? 0) - (b.reorderDay ?? 0))[0] ??
    used[0]
  );
}

export function DepletionPanel({ inv }: { inv: InventoryModel }) {
  const [param, setParam] = usePageParam("in.ing", "");
  const options = useMemo(
    () =>
      inv.rows
        .filter((r) => r.dailyUse > 0 || r.status === "out")
        .sort((a, b) => STATUS_META[a.status].rank - STATUS_META[b.status].rank || (a.cover ?? 0) - (b.cover ?? 0))
        .map((r) => ({ value: r.ing.id, label: r.ing.name, detail: `${STATUS_META[r.status].label} · ${r.status === "out" ? "no stock" : `${(r.cover ?? 0).toFixed(1)} days of cover`}` })),
    [inv.rows],
  );
  const r = inv.rows.find((x) => x.ing.id === param) ?? defaultPick(inv.rows);

  const chart = useMemo(() => {
    if (!r) return null;
    const { today, dayT } = inv;
    const hist = r.history.map((v, i) => ({ t: dayT(today - (r.history.length - 1) + i), v }));
    const proj = r.projection.slice(1).map((v, i) => ({ t: dayT(today + 1 + i), v }));
    const points: LinePoint[] = [...hist, ...proj];
    const par: LinePoint[] = points.map((p) => ({ t: p.t, v: r.par }));
    const ann = inv.deliveries
      .filter((d) => d.ingredientId === r.ing.id && d.day >= today - (r.history.length - 1) && (d.kind === "confirmed" || d.kind === "short"))
      .map((d) => ({
        t: dayT(d.day),
        label: d.kind === "confirmed" ? `Confirmed delivery: ${qty(d.qty, r.ing.unit)} from ${d.supplier}` : d.qty > 0 ? `Short delivery: ${qty(d.qty, r.ing.unit)} of ${qty(d.ordered ?? 0, r.ing.unit)} ordered` : `Back-ordered: nothing arrived of ${qty(d.ordered ?? 0, r.ing.unit)}`,
      }));
    return { points, par, ann, projectFrom: dayT(today), end: dayT(today + PROJECT_DAYS) };
  }, [r, inv]);

  if (!r || !chart) return null;

  const u = r.ing.unit;
  const day = (d: number) => (d === inv.today ? "today" : d === inv.today + 1 ? "tomorrow" : F.dateWithDay(inv.dayT(d)));
  const conf = inv.deliveries.find((d) => d.ingredientId === r.ing.id && d.kind === "confirmed");
  const takeaway =
    r.status === "out"
      ? `Out since ${r.outProduct ? `${r.outProduct} came off the menu` : "this week"}; ${conf ? `${qty(conf.qty, u)} is confirmed for ${day(conf.day)}` : "no delivery is confirmed yet"}`
      : r.outDay != null
        ? `Runs out ${day(r.outDay)} at the usual pace${conf ? ` even after ${day(conf.day)}'s delivery` : ""}; reorder point crossed ${day(r.reorderDay ?? inv.today)}`
        : r.reorderDay != null
          ? `Falls below its ${qty(r.reorder, u)} reorder point ${day(r.reorderDay)}${conf ? `; ${day(conf.day)}'s delivery tops it back up` : ""}`
          : `Stays above its reorder point all week: ${(r.cover ?? 0).toFixed(1)} days of cover at ${qty(r.dailyUse, u)} a day`;

  return (
    <Panel
      span={7}
      id="inv-depletion"
      title="Projected depletion"
      takeaway={takeaway}
      projection
      sources={["RCP", "APP", "CTR"]}
      controls={<Select label="Ingredient" showLabel={false} value={r.ing.id} onChange={(v) => setParam(v)} options={options} className="max-w-56" />}
      footnote={`End-of-day stock. The dashed, shaded last ${PROJECT_DAYS} days are a projection at each weekday's usual pace, with confirmed deliveries only.`}
    >
      {({ tableView }) => (
        <LineChart
          tableView={tableView}
          height={268}
          legend
          series={[
            { key: r.ing.id, label: "On hand", points: chart.points, projectFrom: chart.projectFrom },
            { key: "par", label: "Par level", points: chart.par, ghost: true },
          ]}
          compareLabel="par"
          target={r.reorder}
          targetLabel="Reorder point"
          shade={[{ from: chart.projectFrom, to: chart.end }]}
          annotations={chart.ann}
          yFormat={(v) => qty(v, u)}
          zero
          ariaLabel={`${r.ing.name}: stock over the last 14 days and projected for the next ${PROJECT_DAYS}`}
        />
      )}
    </Panel>
  );
}
