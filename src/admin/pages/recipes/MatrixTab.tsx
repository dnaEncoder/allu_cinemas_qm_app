/* Menu engineering (plan §4.11 tab 2): popularity × margin matrix, the four classes, and the full table.
   Class is the registry's me_class (popularity ≥ 0.7× fair share, margin ≥ unit-weighted average margin).
   The y toggle re-ranks by Margin ₹, Margin % or Interval fit (₹ per kitchen minute); quadrant lines move
   to the unit-weighted mean of the chosen y so the picture stays honest. */
import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/cn";
import { Scatter } from "../../charts";
import * as F from "../../metrics/format";
import { useAggregate } from "../../metrics/hooks";
import type { MeClass } from "../../metrics/registry";
import { usePageParam } from "../../state/filters";
import { DataTable, Panel, PanelGrid, Select, type Column } from "../../ui";
import { CLASS_ACTION, CLASS_ORDER, ClassBadge, ItemIdentity, useItemRows, withoutParams, type ItemRow } from "../menu/common";
import { encodeItems } from "./whatif";

type YMode = "margin" | "marginPct" | "fit";
const Y_META: Record<YMode, { label: string; axis: string; fmt: (v: number) => string }> = {
  margin: { label: "Margin ₹", axis: "Margin per unit", fmt: (v) => F.inr(v) },
  marginPct: { label: "Margin %", axis: "Margin %", fmt: (v) => F.pct(v, 0) },
  fit: { label: "Interval fit", axis: "Interval fit (₹ per kitchen minute)", fmt: (v) => F.inrPerMin(v) },
};

export function MatrixTab() {
  const rows = useItemRows();
  const byItem = useAggregate("item");
  const navigate = useNavigate();
  const { search } = useLocation();
  const [yParam, setY] = usePageParam("rc.y", "margin");
  const y = (["margin", "marginPct", "fit"].includes(yParam) ? yParam : "margin") as YMode;
  const [focus, setFocus] = useState<MeClass | null>(null);

  const plotted = useMemo(() => rows.filter((r) => !r.archived && r.units > 0 && r.margin != null && r.popularity != null), [rows]);
  const unplotted = rows.filter((r) => !r.archived && !plotted.includes(r));
  const yOf = (r: ItemRow) => (y === "margin" ? r.margin! : y === "marginPct" ? (r.marginPct ?? 0) : (r.intervalFit ?? 0));

  // Weighted-average margin from the aggregate's slice totals (the registry's class threshold).
  const anyAcc = byItem.values().next().value;
  const avgMargin = anyAcc && anyAcc.sliceCostedUnits ? anyAcc.sliceMargin / anyAcc.sliceCostedUnits : 0;
  const unitsW = plotted.reduce((s, r) => s + r.units, 0);
  const yLine = y === "margin" ? avgMargin : unitsW ? plotted.reduce((s, r) => s + yOf(r) * r.units, 0) / unitsW : 0;

  const points = plotted.map((r) => ({ id: r.id, label: r.name, x: r.popularity!, y: yOf(r), size: Math.max(0, r.contribution) }));
  const groups = CLASS_ORDER.map((c) => {
    const items = plotted.filter((r) => r.cls === c);
    return { cls: c, items, contribution: items.reduce((s, r) => s + r.contribution, 0) };
  });
  const totalContribution = plotted.reduce((s, r) => s + r.contribution, 0);
  const fitTop = [...plotted].filter((r) => r.intervalFit != null).sort((a, b) => b.intervalFit! - a.intervalFit!);
  const stars = groups[0];
  const takeaway =
    y === "fit" && fitTop.length
      ? `${fitTop[0].name} earns the most per kitchen minute (${F.inrPerMin(fitTop[0].intervalFit!)}); ${fitTop[fitTop.length - 1].name} the least (${F.inrPerMin(fitTop[fitTop.length - 1].intervalFit!)}). In a 15-minute interval, that is the ranking that counts.`
      : `${stars.items.length} stars carry ${F.pct(totalContribution ? stars.contribution / totalContribution : 0, 0)} of contribution; the line between high and low margin sits at ${y === "margin" ? F.inr2(avgMargin) : Y_META[y].fmt(yLine)} (weighted by units sold).`;

  const whatIfHref = (r: ItemRow, price: number) => {
    const sp = new URLSearchParams(search);
    sp.set("rc.tab", "whatif");
    sp.set("rc.items", encodeItems([{ id: r.id, price }]));
    return `/admin/recipes?${sp.toString()}`;
  };
  const suggestion = (r: ItemRow): { text: string; price?: number } => {
    if (!r.cls) return { text: "No class until it sells" };
    if (r.cls === "Plowhorse" && r.margin != null) {
      const gap = Math.max(10, Math.ceil((avgMargin - r.margin) / 10) * 10);
      return { text: `Test +${F.inr(gap)} (margin gap ${F.inr2(avgMargin - r.margin)})`, price: r.price + gap };
    }
    if (r.cls === "Puzzle") return { text: "Feature in the app or pair it in a combo" };
    if (r.cls === "Dog") return r.foodCostPct != null && r.foodCostPct > r.target ? { text: "Re-cost the recipe, or drop it" } : { text: "Rework or drop" };
    return { text: "Keep it; protect quality and placement" };
  };

  const columns: Column<ItemRow>[] = [
    { key: "name", header: "Item", sticky: true, width: "13rem", truncate: false, value: (r) => r.name, render: (r) => <ItemIdentity it={r.item} size={28} /> },
    { key: "units", header: "Units", numeric: true, width: "5.5rem", value: (r) => r.units, format: (v) => F.count(Number(v)) },
    { key: "pop", header: "Popularity", numeric: true, width: "6.5rem", value: (r) => r.popularity, format: (v) => `${Number(v).toFixed(2)}×`, headerTitle: "Units against an even share; 0.7× or more counts as popular" },
    { key: "margin", header: "Margin", unit: "₹", numeric: true, width: "6.5rem", value: (r) => r.margin, format: (v) => F.inr2(Number(v)) },
    { key: "contribution", header: "Contribution", unit: "₹", numeric: true, width: "8rem", value: (r) => r.contribution, format: (v) => F.inrCompact(Number(v)), inlineBar: {} },
    { key: "fit", header: "Interval fit", unit: "₹/min", numeric: true, width: "7rem", value: (r) => r.intervalFit, format: (v) => F.inrPerMin(Number(v)), headerTitle: "Margin per minute of kitchen time" },
    { key: "cls", header: "Class", width: "6.5rem", value: (r) => (r.cls ? CLASS_ORDER.indexOf(r.cls) : 9), render: (r) => <ClassBadge cls={r.cls} />, csv: (r) => r.cls ?? "" },
    {
      key: "action",
      header: "Suggested action",
      width: "17rem",
      sortable: false,
      value: (r) => suggestion(r).text,
      render: (r) => {
        const s = suggestion(r);
        return s.price ? (
          <button type="button" onClick={(e) => (e.stopPropagation(), navigate(whatIfHref(r, s.price!)))} className="truncate text-left text-fg underline decoration-dotted underline-offset-4 hover:decoration-solid">
            {s.text}
          </button>
        ) : (
          <span className="truncate text-fg-2">{s.text}</span>
        );
      },
    },
  ];

  return (
    <div className="space-y-(--adm-gap)">
      <PanelGrid>
        <Panel
          span={8}
          title="Menu engineering matrix"
          takeaway={takeaway}
          sources={["APP", "CTR", "RCP"]}
          controls={<Select<YMode> label="Y" value={y} onChange={(v) => setY(v)} options={(Object.keys(Y_META) as YMode[]).map((k) => ({ value: k, label: Y_META[k].label }))} />}
          footnote={
            <>
              Bubble size = contribution in range. Lines at 0.7× popularity and the unit-weighted average {Y_META[y].label.toLowerCase()}. Classes always use margin ₹.
              {unplotted.length > 0 && ` Not plotted: ${unplotted.map((r) => r.name).join(", ")} (${unplotted.some((r) => r.isNew) ? "no sales yet" : "no sales or no recipe in range"}).`}
            </>
          }
          csv={() => ({ filename: "menu-engineering", rows: [["Item", "Popularity", Y_META[y].label, "Contribution", "Class"], ...plotted.map((r) => [r.name, r.popularity ?? "", yOf(r), Math.round(r.contribution), r.cls ?? ""])] })}
        >
          {({ tableView }) => (
            <Scatter
              tableView={tableView}
              height={520}
              points={points}
              xLabel="Popularity index"
              yLabel={Y_META[y].axis}
              xFormat={(v) => `${v.toFixed(2)}×`}
              yFormat={Y_META[y].fmt}
              sizeLabel="Contribution"
              sizeFormat={F.inrCompact}
              quadrants={{ x: 0.7, y: yLine, labels: ["Puzzles", "Stars", "Dogs", "Plowhorses"] }}
              labelIds={points.map((p) => p.id)}
              selectedIds={focus ? groups.find((g) => g.cls === focus)!.items.map((r) => r.id) : null}
              onSelect={(id) => navigate(`/admin/recipes/${id}${withoutParams(search, "rc.tab", "rc.y")}`)}
              ariaLabel={`Menu engineering: popularity against ${Y_META[y].label}, ${points.length} items`}
            />
          )}
        </Panel>
        <Panel span={4} title="Classes" takeaway={`Hover a class to find its items on the matrix; ${groups.filter((g) => g.items.length).length} of 4 classes are populated.`} sources={["APP", "CTR", "RCP"]}>
          <ul className="space-y-3" onMouseLeave={() => setFocus(null)}>
            {groups.map((g) => (
              <li
                key={g.cls}
                onMouseEnter={() => setFocus(g.cls)}
                onFocus={() => setFocus(g.cls)}
                onBlur={() => setFocus(null)}
                className={cn("rounded-sm border p-3 transition-colors duration-(--dur-instant)", focus === g.cls ? "border-fg-3 bg-tonal" : "border-hairline")}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="flex items-center gap-2">
                    <ClassBadge cls={g.cls} />
                    <span className="text-label text-fg">{g.items.length}</span>
                    <span className="text-caption text-fg-2">{CLASS_ACTION[g.cls]}</span>
                  </p>
                  <p className="text-label tnum text-fg">{F.inrCompact(g.contribution)}</p>
                </div>
                {g.items.length ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {g.items.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => navigate(`/admin/recipes/${r.id}${withoutParams(search, "rc.tab", "rc.y")}`)}
                        className="inline-flex h-7 items-center rounded-full bg-surface-muted px-2.5 text-caption font-semibold text-fg hover:bg-tonal-strong"
                      >
                        {r.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-caption text-fg-2">No items in this class for the range.</p>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      </PanelGrid>
      <Panel title="All items" takeaway={`Sorted by contribution; ${groups[1].items.length} plowhorses are the quickest wins: popular, but under the average margin.`} sources={["APP", "CTR", "RCP"]} flush>
        <DataTable<ItemRow> label="Menu engineering" rows={rows.filter((r) => !r.archived)} columns={columns} rowKey={(r) => r.id} itemLabel={["item", "items"]} defaultSort={{ key: "contribution", dir: "desc" }} onRowClick={(r) => navigate(`/admin/recipes/${r.id}${withoutParams(search, "rc.tab", "rc.y")}`)} csvFilename="menu-engineering" />
      </Panel>
    </div>
  );
}
