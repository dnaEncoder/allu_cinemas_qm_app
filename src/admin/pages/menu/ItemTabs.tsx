/* Item drawer tabs: Options (deltas, defaults, uptake), Performance (units, hour of day, channel,
   bought-with) and Costing (recipe summary). */
import { Link } from "react-router-dom";
import { BookOpen, ChartNoAxesColumn, ListChecks, TrendingUp } from "lucide-react";
import type { OptionGroup } from "@/types";
import { cn } from "@/lib/cn";
import { defaultSelections } from "@/lib/options";
import { BarChart, Bullet, MeterList, SegmentedBar, Sparkline } from "../../charts";
import { CHANNELS } from "../../data/entities";
import * as F from "../../metrics/format";
import { useAdminData } from "../../metrics/hooks";
import { useGlobalSearch } from "../../state/filters";
import { EmptyState, InlineEdit, Select, Tooltip } from "../../ui";
import { SILENT, btnClasses, costStatus, store, withUndo, type ItemRow } from "./common";
import { groupRule, type ItemStats } from "./model";

const signedInr = (v: number) => (v === 0 ? "₹0" : `${v > 0 ? "+" : F.MINUS}${F.inr(Math.abs(v))}`);

function Section({ title, aside, children, className }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-title-sm text-fg">{title}</h3>
        {aside && <span className="text-caption text-fg-2">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Figure({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "danger" | "warning" }) {
  return (
    <div className="min-w-0 bg-surface px-3.5 py-3">
      <p className="truncate text-caption text-fg-2">{label}</p>
      <p className={cn("adm-figure-sm mt-0.5 truncate", tone === "danger" ? "text-danger" : "text-fg")}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-caption text-fg-2">{sub}</p>}
    </div>
  );
}
function Figures({ children, cols = 4 }: { children: React.ReactNode; cols?: 3 | 4 }) {
  return <div className={cn("grid gap-px overflow-hidden rounded-sm border border-hairline bg-hairline", cols === 4 ? "grid-cols-4" : "grid-cols-3")}>{children}</div>;
}

/* ---------------- Options ---------------- */

export function OptionsTab({ row, stats }: { row: ItemRow; stats: ItemStats | null }) {
  const product = row.item.product;
  if (!product.optionGroups.length)
    return <EmptyState size="panel" icon={ListChecks} title="No options" body="Guests add this item as it is. Option groups are set when an item is created; this demo can't add groups to an item with sales history." />;

  const setDefault = (g: OptionGroup, optionId: string | null) => {
    const groups = product.optionGroups.map((x) => (x.id !== g.id ? x : { ...x, options: x.options.map((o) => ({ ...o, default: o.id === optionId ? true : undefined })) }));
    const name = g.options.find((o) => o.id === optionId)?.name ?? "none";
    withUndo(() => store().updateProduct(row.id, { optionGroups: groups }, SILENT), `${row.name} · ${g.name} default is now ${name}`, "Quick add and the customise sheet open with it");
  };

  return (
    <div className="space-y-6">
      <p className="text-label text-fg-2">Price changes apply to every order placed from now. Uptake is the share of {F.count(stats?.units ?? 0)} units sold in range that chose each option.</p>
      {product.optionGroups.map((g) => {
        const defaultId = g.options.find((o) => o.default)?.id ?? null;
        return (
          <section key={g.id} className="rounded-sm border border-hairline">
            <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
              <div className="min-w-0">
                <h3 className="text-label font-semibold text-fg">{g.name}</h3>
                <p className="text-caption text-fg-2">{groupRule(g)}</p>
              </div>
              {g.type === "single" && (
                <Select<string>
                  label="Default"
                  value={defaultId ?? "__none"}
                  onChange={(v) => setDefault(g, v === "__none" ? null : v)}
                  placement="bottom-end"
                  options={[...(g.required ? [] : [{ value: "__none", label: "No default" }]), ...g.options.map((o) => ({ value: o.id, label: o.name }))]}
                />
              )}
            </div>
            <table className="w-full text-label">
              <caption className="sr-only">{g.name} choices</caption>
              <thead>
                <tr className="text-left text-overline text-fg-2">
                  <th scope="col" className="py-2 pr-2 pl-4 font-semibold">
                    Choice
                  </th>
                  <th scope="col" className="w-32 px-2 text-right font-semibold">
                    Price · ₹
                  </th>
                  <th scope="col" className="w-44 pr-4 pl-3 font-semibold">
                    Uptake
                  </th>
                </tr>
              </thead>
              <tbody>
                {g.options.map((o) => {
                  const key = `${g.id}:${o.id}`;
                  const delta = row.item.optionDeltas[key] ?? o.priceDelta;
                  const share = stats && stats.units ? (stats.uptake.get(key) ?? 0) / stats.units : null;
                  return (
                    <tr key={o.id} className="border-t border-hairline">
                      <td className="py-2 pr-2 pl-4 text-fg">
                        {o.name}
                        {o.default && <span className="ml-2 rounded-full bg-tonal px-2 py-0.5 text-caption text-fg-2">Default</span>}
                      </td>
                      <td className="px-2 text-right">
                        {row.archived ? (
                          <span className="tnum text-fg">{signedInr(delta)}</span>
                        ) : (
                          <InlineEdit
                            value={delta}
                            label={`${o.name} price change for ${row.name}`}
                            prefix="₹"
                            min={-999}
                            max={999}
                            decimals={0}
                            align="right"
                            inputWidth="6rem"
                            edited={delta !== o.priceDelta}
                            format={(v) => signedInr(Number(v))}
                            validate={(v) => (row.price + Number(v) < 1 ? `${row.name} would cost under ₹1` : null)}
                            onCommit={(v) => {
                              const n = Number(v);
                              if (n === delta) return;
                              withUndo(() => store().setOptionDelta(row.id, key, n, SILENT), `${row.name} · ${o.name}: ${signedInr(delta)} → ${signedInr(n)}`, `${row.name} with ${o.name} now ${F.inr(row.price + n)} before GST`);
                            }}
                          />
                        )}
                      </td>
                      <td className="pr-4 pl-3">
                        {share == null ? (
                          <span className="text-caption text-fg-2">No sales yet</span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-tonal" aria-hidden>
                              <span className="block h-full rounded-full bg-viz-1" style={{ width: `${Math.round(share * 100)}%` }} />
                            </span>
                            <span className="w-12 text-right tnum text-fg">{F.pct(share, 0)}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}

/* ---------------- Performance ---------------- */

export function PerformanceTab({ row, stats }: { row: ItemRow; stats: ItemStats | null }) {
  const { ctx, range } = useAdminData();
  if (!stats || !stats.units)
    return (
      <EmptyState
        size="panel"
        icon={ChartNoAxesColumn}
        title={row.isNew ? "No sales yet" : `No sales in ${range.label.toLowerCase()}`}
        body={row.isNew ? `${row.name} went live${row.item.createdAt ? ` at ${F.clock(row.item.createdAt)}` : ""}. Units, hours and baskets appear here as orders come in.` : "Pick a longer range above the table to see its history."}
      />
    );
  const days = range.to - range.from + 1;
  const firstH = stats.hours.findIndex((v) => v > 0);
  const lastH = 23 - [...stats.hours].reverse().findIndex((v) => v > 0);
  const hours = stats.hours.slice(firstH, lastH + 1).map((v, i) => ({ key: String(firstH + i), label: F.minuteOfDay((firstH + i) * 60).replace(":00", ""), value: v }));
  const peak = hours.reduce((a, b) => (b.value > a.value ? b : a), hours[0]);
  const bought = [...stats.withOther.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([idx, n]) => ({ key: String(idx), label: ctx.catalog[idx]?.product.name ?? "Item", value: n / stats.orders, format: (v: number) => F.pct(v, 0), definition: `${F.count(n)} of ${F.count(stats.orders)} orders with ${row.name}` }));
  const chParts = CHANNELS.map((c) => ({ key: c.id, label: c.label, value: stats.channels[c.id] })).filter((p) => p.value > 0);

  return (
    <div className="space-y-7">
      <Figures>
        <Figure label="Units" value={F.count(row.units)} sub={`${F.count(Math.round(row.units / days))} a day`} />
        <Figure label="Net sales" value={F.inrCompact(row.net)} sub={row.mix != null ? `${F.pct(row.mix, 1)} of sales` : undefined} />
        <Figure label="Contribution" value={F.inrCompact(row.contribution)} sub="Net sales − food cost" />
        <Figure label="Orders" value={F.count(stats.orders)} sub={`${(row.units / stats.orders).toFixed(2)} per order`} />
      </Figures>

      <Section title="Units per day" aside={range.label}>
        <Sparkline points={row.spark} height={56} tone="series" area hover format={(v) => `${F.count(v)} units`} ariaLabel={`${row.name} units per day`} />
      </Section>

      <Section title="When it sells" aside={`Peak ${peak.label} · units by hour ordered`}>
        <BarChart data={hours} orientation="v" height={168} valueFormat={(v) => F.count(v)} sort="none" showValues={false} valueLabel="Units" ariaLabel={`${row.name} units by hour of day`} />
      </Section>

      <Section title="How it's ordered" aside="Units by channel">
        <SegmentedBar parts={chParts} dimension="channel" variant="tall" legend format={(v) => F.count(v)} ariaLabel={`${row.name} units by channel`} />
      </Section>

      <Section title="Bought with" aside="Share of its orders that also had">
        {bought.length ? <MeterList rows={bought} max={1} labelWidth="12rem" ariaLabel={`Items bought with ${row.name}`} /> : <p className="text-label text-fg-2">Usually bought on its own.</p>}
      </Section>
    </div>
  );
}

/* ---------------- Costing ---------------- */

export function CostingTab({ row }: { row: ItemRow }) {
  const { ctx } = useAdminData();
  const search = useGlobalSearch();
  const href = `/admin/recipes/${row.id}${search}`;
  if (!row.hasRecipe || row.cost == null)
    return <EmptyState size="panel" icon={BookOpen} title="No recipe yet" body="Without a recipe, food cost, margin and the menu-engineering class can't be worked out. Add the ingredients on the Recipes page." action={{ label: "Add a recipe", to: href }} />;
  const bd = ctx.cost.breakdown(row.id, defaultSelections(row.item.product));
  const status = costStatus(row.foodCostPct, row.target);
  const lines = (bd?.lines ?? []).slice().sort((a, b) => b.cost - a.cost);
  const top = lines.slice(0, 4);
  const rest = lines.slice(4).reduce((s, l) => s + l.cost, 0);
  return (
    <div className="space-y-7">
      <Figures cols={3}>
        <Figure label="Food cost" value={F.inr2(row.cost)} sub="Default configuration" />
        <Figure label="Food cost %" value={F.pct(row.foodCostPct!, 1)} sub={`Target ${F.pct(row.target, 0)}`} tone={status === "danger" ? "danger" : undefined} />
        <Figure label="Margin per unit" value={F.inr2(row.margin!)} sub={row.marginPct != null ? `${F.pct(row.marginPct, 1)} of ${F.inr(row.price)}` : undefined} />
      </Figures>
      <div>
        <p className="mb-1.5 text-label text-fg">Food cost against the {row.categoryLabel.toLowerCase()} target</p>
        <Bullet value={row.foodCostPct!} target={row.target} direction="down" max={Math.max(0.6, row.foodCostPct! * 1.2)} format={(v) => F.pct(v, 1)} label={`${row.name} food cost`} />
      </div>
      <Figures cols={3}>
        <Figure label="Interval fit" value={row.intervalFit != null ? F.inrPerMin(row.intervalFit) : F.DASH} sub={`${row.prepMinutes} min prep`} />
        <Figure label="Contribution" value={F.inrCompact(row.contribution)} sub="In range" />
        <Figure label="Class" value={row.cls ?? "Not yet"} sub={row.popularity != null ? `${row.popularity.toFixed(2)}× popularity` : "Needs sales"} />
      </Figures>
      <Section title="Biggest cost lines" aside={bd ? `${F.inr2(bd.total)} incl. ${F.inr2(bd.wastage)} wastage` : undefined}>
        <MeterList
          rows={[
            ...top.map((l) => ({ key: l.ingredientId + l.source, label: l.name, value: l.cost, format: (v: number) => F.inr2(v), definition: `${l.qty} ${l.unit} × ${F.inr2(l.unitCost)}` })),
            ...(rest > 0 ? [{ key: "rest", label: `${lines.length - 4} more`, value: rest, format: (v: number) => F.inr2(v) }] : []),
          ]}
          labelWidth="12rem"
          ariaLabel={`${row.name} cost lines`}
        />
      </Section>
      <div className="flex flex-wrap items-center gap-3">
        <Link to={href} className={btnClasses({ variant: "outline" })}>
          <BookOpen size={16} strokeWidth={1.75} aria-hidden />
          Open recipe
        </Link>
        <Tooltip content="Project a new price with demand response">
          <Link to={`/admin/recipes${search}${search ? "&" : "?"}rc.tab=whatif&rc.items=${encodeURIComponent(`${row.id}:${row.price}`)}`} className={btnClasses({ variant: "text" })}>
            <TrendingUp size={16} strokeWidth={1.75} aria-hidden />
            Try a price in What-if
          </Link>
        </Tooltip>
      </div>
    </div>
  );
}
