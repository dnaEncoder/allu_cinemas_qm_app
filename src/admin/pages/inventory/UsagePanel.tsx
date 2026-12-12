/* Usage vs purchase: theoretical usage (recipes × units sold) per ingredient over 28 days, ranked,
   with what was bought as the compare tick. One hue; the gap is the story. */
import { BarChart } from "../../charts";
import * as F from "../../metrics/format";
import { Panel } from "../../ui";
import { AVG_DAYS, type InventoryModel } from "./model";

const TOP = 8;

export function UsagePanel({ inv }: { inv: InventoryModel }) {
  const ranked = inv.rows.filter((r) => r.used28Value > 0).sort((a, b) => b.used28Value - a.used28Value);
  const top = ranked.slice(0, TOP);
  const { used28Value: used, bought28Value: bought } = inv.totals;
  const gap = used > 0 ? (bought - used) / used : 0;
  const widest = [...ranked].sort((a, b) => Math.abs(b.bought28Value - b.used28Value) - Math.abs(a.bought28Value - a.used28Value))[0];
  const topShare = used > 0 ? top.reduce((s, r) => s + r.used28Value, 0) / used : 0;
  const takeaway =
    Math.abs(gap) < 0.02
      ? `Purchases matched usage within 2% (${F.inrCompact(used)} used); the top ${TOP} ingredients are ${F.pct(topShare, 0)} of it`
      : `Bought ${F.pct(Math.abs(gap), 0)} ${gap > 0 ? "more" : "less"} than recipes used (${F.inrCompact(bought)} vs ${F.inrCompact(used)})${widest ? `; widest gap on ${widest.ing.name.toLowerCase()}` : ""}`;

  return (
    <Panel
      span={5}
      id="inv-usage"
      title="Usage vs purchase"
      takeaway={takeaway}
      sources={["RCP", "APP", "CTR"]}
      estimate
      footnote={`Last ${AVG_DAYS} complete days at today's unit costs. Bar: theoretical usage. Tick: purchased.`}
      csv={() => ({ filename: "inventory-usage-vs-purchase", rows: [["Ingredient", "Usage (₹)", "Purchased (₹)"], ...ranked.map((r) => [r.ing.name, Math.round(r.used28Value), Math.round(r.bought28Value)])] })}
    >
      {({ tableView }) => <BarChart tableView={tableView} data={top.map((r) => ({ key: r.ing.id, label: r.ing.name, value: r.used28Value, compare: r.bought28Value }))} valueFormat={F.inrCompact} sort="desc" valueLabel="Theoretical usage" compareLabel="Purchased" ariaLabel="Ingredient usage against purchases, last 28 days" />}
    </Panel>
  );
}
