/* Reorder soon: ingredients below par or crossing their reorder point within three days, ranked by
   days of cover, each with the next unordered slot sized to its cycle. "Create PO" is shown but inert
   until Inventory launches. */
import { FilePlus2, Truck } from "lucide-react";
import { cn } from "@/lib/cn";
import * as F from "../../metrics/format";
import { Panel, StatusLabel } from "../../ui";
import { qty, type InventoryModel } from "./model";
import { SoonBtn, StockStatusLabel } from "./parts";

const MAX_ROWS = 7;
const HORIZON = 3;

export function ReorderPanel({ inv }: { inv: InventoryModel }) {
  const list = inv.rows
    .filter((r) => r.dailyUse > 0 && !r.inHouse && (r.status !== "ok" || (r.reorderDay != null && r.reorderDay <= inv.today + HORIZON)))
    .sort((a, b) => (a.cover ?? 0) - (b.cover ?? 0) || a.ing.name.localeCompare(b.ing.name));
  const shown = list.slice(0, MAX_ROWS);
  const orderValue = list.reduce((s, r) => s + r.suggest * r.ing.unitCost, 0);
  const suppliers = new Set(list.filter((r) => r.suggest > 0).map((r) => r.supplier)).size;
  const dayLabel = (day: number) => (day === inv.today ? "today" : day === inv.today + 1 ? "tomorrow" : F.dateWithDay(inv.dayT(day)));
  const wd = (day: number) => (day === inv.today + 1 ? "tomorrow" : F.weekdayShort(new Date(inv.dayT(day)).getDay()));

  return (
    <Panel
      span={4}
      id="inv-reorder"
      title={`Reorder soon (${list.length})`}
      takeaway={list.length ? `Next purchase orders come to about ${F.inrCompact(orderValue)} across ${suppliers} supplier${suppliers === 1 ? "" : "s"}` : "Nothing needs ordering in the next three days"}
      projection
      footnote="Ranked by days of cover. Order sizes cover each supplier's cycle at the usual weekday pace plus the reorder point."
      bodyClassName="flex flex-col"
    >
      <ol className="-mt-1 divide-y divide-hairline">
        {shown.map((r, i) => {
          const conf = inv.deliveries.find((d) => d.ingredientId === r.ing.id && d.kind === "confirmed");
          return (
            <li key={r.ing.id} className="flex gap-3 py-2.5">
              <span className="mt-0.5 w-4 shrink-0 text-right text-caption text-fg-3 tnum">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-label font-medium text-fg">{r.ing.name}</p>
                  {r.status !== "ok" ? (
                    <StockStatusLabel status={r.status} size="sm" />
                  ) : (
                    <StatusLabel severity="info" size="sm">
                      Due {wd(r.reorderDay ?? inv.today)}
                    </StatusLabel>
                  )}
                </div>
                <p className="mt-0.5 text-caption text-fg-2 tnum">
                  <span className={cn("font-semibold", r.status === "out" ? "text-danger" : "text-fg")}>{r.status === "out" ? "No stock" : `${(r.cover ?? 0).toFixed(1)} days`}</span>
                  {r.status !== "out" && " of cover"}
                  {r.planned ? (
                    <>
                      {" "}
                      · order {qty(r.suggest, r.ing.unit)} · {F.inrCompact(r.suggest * r.ing.unitCost)}
                    </>
                  ) : (
                    " · covered by confirmed orders"
                  )}
                </p>
                <p className="mt-0.5 flex items-center gap-1 truncate text-caption text-fg-2">
                  <Truck size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-3" />
                  <span className="truncate">
                    {r.supplier}
                    {conf ? ` · ${qty(conf.qty, r.ing.unit)} confirmed ${dayLabel(conf.day)}` : r.planned ? ` · next slot ${dayLabel(r.planned.day)}` : ""}
                  </span>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {list.length > MAX_ROWS && <p className="mt-1 text-caption text-fg-2">{list.length - MAX_ROWS} more in the stock table.</p>}
      <div className="mt-auto pt-3 [&>span]:flex [&>span]:w-full">
        <SoonBtn icon={FilePlus2} variant="primary" className="w-full">
          Create purchase orders
        </SoonBtn>
      </div>
    </Panel>
  );
}
