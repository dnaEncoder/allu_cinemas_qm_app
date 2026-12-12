/* Deliveries & counts: a nine-day strip (two days back, today, six ahead). Each day lists its stock
   counts and one chip per supplier delivery, worded by state (delivered, short, confirmed, planned)
   so state never rests on colour. Hover or focus a chip for the lines. */
import { useMemo } from "react";
import {
  CalendarCheck,
  CircleCheck,
  ClipboardList,
  Hourglass,
  TriangleAlert,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { ChartTable } from "../../charts";
import * as F from "../../metrics/format";
import { Panel, Tooltip } from "../../ui";
import { qty, type Delivery, type InventoryModel } from "./model";

const BACK = 2;
const AHEAD = 6;
const MAX_CHIPS = 4;

const KIND: Record<
  Delivery["kind"],
  { label: string; icon: LucideIcon; iconCls: string; chip: string }
> = {
  delivered: {
    label: "Delivered",
    icon: CircleCheck,
    iconCls: "text-success",
    chip: "border-hairline bg-surface",
  },
  short: {
    label: "Short",
    icon: TriangleAlert,
    iconCls: "text-danger",
    chip: "border-hairline bg-danger-soft",
  },
  confirmed: {
    label: "Confirmed",
    icon: Truck,
    iconCls: "text-fg-2",
    chip: "border-hairline bg-tonal",
  },
  planned: {
    label: "Planned",
    icon: Hourglass,
    iconCls: "text-fg-3",
    chip: "border-dashed border-fg-3 bg-transparent",
  },
};

interface Group {
  key: string;
  supplier: string;
  kind: Delivery["kind"];
  lines: Delivery[];
  value: number;
}

export function DeliveriesPanel({ inv }: { inv: InventoryModel }) {
  const names = useMemo(
    () => new Map(inv.rows.map((r) => [r.ing.id, r.ing])),
    [inv.rows],
  );
  const days = useMemo(() => {
    const out: {
      day: number;
      groups: Group[];
      counts: InventoryModel["counts"];
    }[] = [];
    for (let d = inv.today - BACK; d <= inv.today + AHEAD; d++) {
      const byKey = new Map<string, Group>();
      for (const x of inv.deliveries) {
        if (x.day !== d) continue;
        const k = `${x.supplier}|${x.kind === "short" ? "short" : x.kind}`;
        const g = byKey.get(k) ?? {
          key: k,
          supplier: x.supplier,
          kind: x.kind,
          lines: [],
          value: 0,
        };
        g.lines.push(x);
        g.value += x.value;
        byKey.set(k, g);
      }
      // Problems first, then by value.
      const groups = [...byKey.values()].sort(
        (a, b) =>
          (a.kind === "short" ? -1 : 0) - (b.kind === "short" ? -1 : 0) ||
          b.value - a.value,
      );
      out.push({
        day: d,
        groups,
        counts: inv.counts.filter((c) => c.day === d),
      });
    }
    return out;
  }, [inv]);

  const confirmed = inv.deliveries.filter((d) => d.kind === "confirmed");
  const planned = inv.deliveries.filter((d) => d.kind === "planned");
  const short = inv.deliveries.filter(
    (d) => d.kind === "short" && d.day >= inv.today - BACK,
  );
  const shortIng = short[0] ? names.get(short[0].ingredientId)?.name : null;
  const nextCount = inv.counts.find((c) => !c.done);
  const takeaway = [
    `${new Set(confirmed.map((d) => d.supplier)).size} suppliers confirmed for the next two days`,
    `${new Set(planned.map((d) => `${d.supplier}|${d.day}`)).size} more slots need a purchase order`,
    shortIng ? `${shortIng.toLowerCase()} back-ordered` : null,
    nextCount
      ? `next ${nextCount.label.toLowerCase()} ${nextCount.day === inv.today + 1 ? "tomorrow" : F.dateWithDay(inv.dayT(nextCount.day))}`
      : null,
  ]
    .filter(Boolean)
    .join("; ");

  const lineText = (x: Delivery) => {
    const ing = names.get(x.ingredientId);
    if (!ing) return "";
    if (x.kind === "short")
      return x.qty > 0
        ? `${ing.name}: ${qty(x.qty, ing.unit)} of ${qty(x.ordered ?? 0, ing.unit)}`
        : `${ing.name}: none of ${qty(x.ordered ?? 0, ing.unit)}`;
    return `${ing.name}: ${qty(x.qty, ing.unit)}`;
  };

  return (
    <Panel
      span={12}
      id="inv-deliveries"
      title="Deliveries & counts"
      takeaway={takeaway}
      projection
      footnote="Supplier slots and quantities follow each supplier's delivery days and an order-up-to policy; planned slots have no purchase order yet. In-house prep isn't listed."
    >
      {({ tableView }) =>
        tableView ? (
          <ChartTable
            caption="Deliveries and stock counts"
            columns={[
              { key: "day", header: "Day" },
              { key: "what", header: "What" },
              { key: "state", header: "State" },
              { key: "lines", header: "Lines" },
              { key: "value", header: "Value", align: "right" },
            ]}
            rows={days.flatMap((d) => [
              ...d.counts.map((c) => ({
                day: F.dateWithDay(inv.dayT(d.day)),
                what: c.label,
                state: c.done ? "Done" : "Scheduled",
                lines: c.detail,
                value: F.DASH,
              })),
              ...d.groups.map((g) => ({
                day: F.dateWithDay(inv.dayT(d.day)),
                what: g.supplier,
                state: KIND[g.kind].label,
                lines: g.lines.map(lineText).join(", "),
                value: g.value ? F.inrCompact(g.value) : F.DASH,
              })),
            ])}
          />
        ) : (
          <div className="adm-plot-well overflow-x-auto">
            <div className="grid min-w-[67.5rem] grid-cols-9">
              {days.map((d) => {
                const isToday = d.day === inv.today;
                const past = d.day < inv.today;
                const extra = d.groups.slice(MAX_CHIPS);
                return (
                  <div
                    key={d.day}
                    className={cn(
                      "relative min-w-0 border-l border-hairline px-2 pt-2.5 pb-3 first:border-l-0",
                      isToday && "bg-accent-soft",
                    )}
                  >
                    {isToday && (
                      <span
                        aria-hidden
                        className="absolute inset-x-0 top-0 h-0.5 bg-mark"
                      />
                    )}
                    <p
                      className={cn(
                        "text-overline",
                        isToday ? "text-fg" : "text-fg-2",
                      )}
                    >
                      {isToday
                        ? "Today"
                        : F.weekdayShort(new Date(inv.dayT(d.day)).getDay())}
                    </p>
                    <p
                      className={cn(
                        "text-label tnum",
                        past ? "text-fg-2" : "text-fg",
                      )}
                    >
                      {F.dateShort(inv.dayT(d.day))}
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {d.counts.map((c) => (
                        <li
                          key={c.label}
                          className="[&>span]:flex [&>span]:w-full"
                        >
                          <Tooltip
                            content={`${c.label} · ${c.detail}${c.done ? " · done" : ""}`}
                          >
                            <span
                              tabIndex={0}
                              className="flex w-full min-w-0 items-center gap-1.5 rounded-xs border border-hairline bg-surface px-2 py-1 text-caption text-fg outline-none focus-visible:outline-2 focus-visible:outline-focus"
                            >
                              {c.done ? (
                                <CalendarCheck
                                  size={16}
                                  strokeWidth={1.75}
                                  aria-hidden
                                  className="shrink-0 text-success"
                                />
                              ) : (
                                <ClipboardList
                                  size={16}
                                  strokeWidth={1.75}
                                  aria-hidden
                                  className="shrink-0 text-fg-2"
                                />
                              )}
                              <span className="truncate">
                                {c.label.replace(
                                  "Perishables spot count",
                                  "Spot count",
                                )}
                              </span>
                            </span>
                          </Tooltip>
                        </li>
                      ))}
                      {d.groups.slice(0, MAX_CHIPS).map((g) => {
                        const k = KIND[g.kind];
                        const Icon = k.icon;
                        return (
                          <li
                            key={g.key}
                            className="[&>span]:flex [&>span]:w-full"
                          >
                            <Tooltip
                              content={
                                <span className="block">
                                  <span className="block font-semibold">
                                    {g.supplier} · {k.label.toLowerCase()}
                                  </span>
                                  {g.lines.map((x) => (
                                    <span
                                      key={x.ingredientId}
                                      className="block tnum"
                                    >
                                      {lineText(x)}
                                    </span>
                                  ))}
                                  {g.value > 0 && (
                                    <span className="mt-0.5 block text-fg-2 tnum">
                                      {F.inrCompact(g.value)} at today's costs
                                    </span>
                                  )}
                                </span>
                              }
                            >
                              <span
                                tabIndex={0}
                                className={cn(
                                  "block w-full min-w-0 rounded-xs border px-2 py-1 outline-none focus-visible:outline-2 focus-visible:outline-focus",
                                  k.chip,
                                )}
                              >
                                <span className="flex min-w-0 items-start gap-1.5 text-caption font-medium text-fg">
                                  <Icon
                                    size={16}
                                    strokeWidth={1.75}
                                    aria-hidden
                                    className={cn("shrink-0", k.iconCls)}
                                  />
                                  <span className="line-clamp-2 min-w-0 break-words">
                                    {g.supplier}
                                  </span>
                                </span>
                                <span className="block truncate pl-5.5 text-caption text-fg-2 tnum">
                                  {k.label}
                                  <span className="sr-only">
                                    , {g.lines.length} line
                                    {g.lines.length === 1 ? "" : "s"}
                                  </span>
                                </span>
                              </span>
                            </Tooltip>
                          </li>
                        );
                      })}
                      {extra.length > 0 && (
                        <li>
                          <Tooltip
                            content={extra
                              .map(
                                (g) =>
                                  `${g.supplier} (${KIND[g.kind].label.toLowerCase()})`,
                              )
                              .join(", ")}
                          >
                            <span
                              tabIndex={0}
                              className="block rounded-xs px-2 text-caption text-fg-2 outline-none focus-visible:outline-2 focus-visible:outline-focus"
                            >
                              +{extra.length} more
                            </span>
                          </Tooltip>
                        </li>
                      )}
                      {!d.counts.length && !d.groups.length && (
                        <li className="px-2 text-caption text-fg-3">
                          Nothing due
                        </li>
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        )
      }
    </Panel>
  );
}
