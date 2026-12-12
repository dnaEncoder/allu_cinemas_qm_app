/* Stock table: every ingredient, on hand against par (bullet with the reorder tick), cover, a 14-day
   depletion sparkline and a worded status. Sorted worst first. */
import { useMemo } from "react";
import { Sparkline } from "../../charts";
import * as F from "../../metrics/format";
import { DataTable, Panel, type Column } from "../../ui";
import { qty, type InventoryModel, type StockRow } from "./model";
import { StockBullet, StockStatusLabel } from "./parts";
import { STATUS_META } from "./status";

export function StockPanel({ inv }: { inv: InventoryModel }) {
  const counts = useMemo(() => {
    const c = { out: 0, reorder: 0, low: 0, ok: 0 };
    for (const r of inv.rows) c[r.status] += 1;
    return c;
  }, [inv.rows]);

  const columns = useMemo<Column<StockRow>[]>(
    () => [
      {
        key: "name",
        header: "Ingredient",
        sticky: true,
        width: "11.5rem",
        truncate: false,
        value: (r) => r.ing.name,
        render: (r) => (
          <span className="block min-w-0">
            <span className="block truncate font-medium text-fg">{r.ing.name}</span>
            <span className="block truncate text-caption text-fg-2">
              {r.outProduct ? `${r.outProduct} off the menu` : r.inHouse ? `Prepped daily · in ${r.usedIn.length} item${r.usedIn.length === 1 ? "" : "s"}` : `${r.supplier} · in ${r.usedIn.length} item${r.usedIn.length === 1 ? "" : "s"}`}
            </span>
          </span>
        ),
        csv: (r) => r.ing.name,
      },
      {
        key: "onHand",
        header: "On hand / par",
        numeric: true,
        width: "7.5rem",
        value: (r) => r.onHand,
        render: (r) => (
          <span className="whitespace-nowrap tnum">
            <span className="text-fg">{qty(r.onHand, r.ing.unit, { unit: false })}</span>
            <span className="text-fg-2"> / {qty(r.par, r.ing.unit)}</span>
          </span>
        ),
        csv: (r) => `${Math.round(r.onHand)} / ${r.par} ${r.ing.unit}`,
      },
      {
        key: "level",
        header: "Level vs par",
        headerTitle: "Bar: on hand. Gold tick: par. Hollow tick: reorder point.",
        width: "7.5rem",
        value: (r) => (r.par ? r.onHand / r.par : 0),
        render: (r) => (r.par > 0 ? <StockBullet r={r} /> : <span className="text-caption text-fg-3">Not used</span>),
        csv: (r) => (r.par ? Math.round((r.onHand / r.par) * 100) / 100 : ""),
      },
      {
        key: "cover",
        header: "Days",
        headerTitle: "Days of cover: on hand divided by the usual daily use for the coming days.",
        numeric: true,
        width: "4.25rem",
        value: (r) => r.cover,
        format: (v) => (Number(v) >= 30 ? "30+" : Number(v).toFixed(1)),
      },
      {
        key: "status",
        header: "Status",
        width: "6.5rem",
        value: (r) => STATUS_META[r.status].rank * 1000 + Math.min(999, r.cover ?? 999),
        render: (r) => <StockStatusLabel status={r.status} size="sm" />,
        csv: (r) => STATUS_META[r.status].label,
      },
      {
        key: "spark",
        header: "14 days",
        sortable: false,
        width: "5.5rem",
        render: (r) => <Sparkline points={r.history} width={64} height={24} hover format={(v) => qty(v, r.ing.unit)} ariaLabel={`${r.ing.name}, stock over the last 14 days`} />,
        csv: (r) => r.history.map((h) => Math.round(h)).join(" "),
      },
      {
        key: "value",
        header: "Value",
        unit: "₹",
        numeric: true,
        width: "6rem",
        defaultHidden: true,
        value: (r) => r.value,
        format: (v) => F.inrCompact(Number(v)),
      },
    ],
    [],
  );

  const issues = [counts.out ? `${counts.out} out` : null, counts.reorder ? `${counts.reorder} under the reorder point` : null, counts.low ? `${counts.low} below par` : null].filter(Boolean);
  const takeaway = issues.length ? `${issues.join(", ").replace(/, ([^,]*)$/, " and $1")}; ${counts.ok} of ${inv.rows.length} ingredients are healthy` : `All ${inv.rows.length} ingredients are above par`;

  return (
    <Panel
      span={8}
      id="inv-stock"
      title="Stock on hand"
      takeaway={takeaway}
      sources={["RCP", "APP", "CTR"]}
      projection
      flush
    >
      <DataTable<StockRow>
        label="Stock on hand"
        rows={inv.rows}
        columns={columns}
        rowKey={(r) => r.ing.id}
        itemLabel={["ingredient", "ingredients"]}
        search={{ placeholder: "Search ingredients or suppliers", match: (r, q) => `${r.ing.name} ${r.supplier}`.toLowerCase().includes(q.toLowerCase()) }}
        defaultSort={{ key: "status", dir: "asc" }}
        maxHeight="38rem"
        rowDimmed={(r) => r.par === 0}
        csvFilename="inventory-preview-stock"
      />
    </Panel>
  );
}
