/* What-if pricing (plan §4.11 tab 3). A scenario of one or more items with new prices, an ingredient
   cost change, a demand response (elasticity) and optional spillover, projected over the selected range.
   Everything is labelled a projection; "Apply price to menu" writes through the Menu page's action. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, CircleAlert, RotateCcw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { BarChart, Legend } from "../../charts";
import { HATCH_45 } from "../../charts/hatch";
import * as F from "../../metrics/format";
import { useAdminData, useFilters } from "../../metrics/hooks";
import { usePageParam } from "../../state/filters";
import { useAdminStore } from "../../state/store";
import { showToast } from "../../state/toast";
import { Checkbox, Combobox, IconBtn, InfoPopover, NumberField, Panel, PanelGrid, Tooltip } from "../../ui";
import { Btn, ItemIdentity, SILENT, useItemRows, withUndo, type ItemRow } from "../menu/common";
import { ELASTICITY_PRESETS, SPILL_SHARE, contributionDeltaAt, decodeItems, encodeItems, projectScenario, type Figures, type ScenarioInput } from "./whatif";

const SAVED_KEY = "cf-admin-scenarios";
interface Saved {
  name: string;
  items: string;
  k: number;
  e: number;
  sp: boolean;
}
function readSaved(): Saved[] {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

const eText = (v: number) => (v === 0 ? "0" : `${F.MINUS}${Math.abs(v).toFixed(1)}`);
const signedPct = (v: number, dp = 1) => F.pct(v, dp, { signed: true });

export function WhatIfTab() {
  const { ctx } = useAdminData();
  const { range } = useFilters();
  const rows = useItemRows();
  const live = useMemo(() => rows.filter((r) => !r.archived), [rows]);
  const byId = useMemo(() => new Map(live.map((r) => [r.id, r])), [live]);
  const defaultE = ctx.settings.costing.elasticity;

  const caramel = byId.get("caramel-popcorn") ?? live[0];
  const fallback = caramel ? encodeItems([{ id: caramel.id, price: caramel.price + 20 }]) : "";
  const [itemsParam, setItemsParam] = usePageParam("rc.items", fallback);
  const [kParam, setK] = usePageParam("rc.k", "0");
  const [eParam, setE] = usePageParam("rc.e", String(defaultE));
  const [spParam, setSp] = usePageParam("rc.sp", "0");
  const items = decodeItems(itemsParam).filter((i) => byId.has(i.id));
  const k = Math.max(-0.5, Math.min(1, Number(kParam) / 100 || 0));
  const e = Math.max(-3, Math.min(0, Number.isFinite(Number(eParam)) ? Number(eParam) : defaultE));
  const spill = spParam === "1";
  const sc: ScenarioInput = { items, costChange: k, elasticity: e, spillover: spill };
  const res = useMemo(() => projectScenario(live, sc), [live, itemsParam, k, e, spill]); // eslint-disable-line react-hooks/exhaustive-deps
  const [saved, setSaved] = useState<Saved[]>(readSaved);

  const setItems = (next: { id: string; price: number }[]) => setItemsParam(encodeItems(next));
  const setPrice = (id: string, price: number) => setItems(items.map((i) => (i.id === id ? { ...i, price } : i)));
  const available = live.filter((r) => !items.some((i) => i.id === r.id));
  const changed = items.filter((i) => byId.get(i.id)!.price !== i.price);

  const apply = () => {
    if (!changed.length) return;
    const lines = changed.map((i) => `${byId.get(i.id)!.name} ${F.inr(byId.get(i.id)!.price)} → ${F.inr(i.price)}`);
    withUndo(() => changed.map((i) => useAdminStore.getState().setPrice(i.id, i.price, SILENT)), changed.length === 1 ? lines[0] : `${changed.length} prices applied to the menu`, changed.length === 1 ? "Live from now: today's later orders use the new price" : lines.join(" · "));
  };
  const save = () => {
    const name = items.map((i) => `${byId.get(i.id)?.name} ${F.inr(i.price)}`).join(", ") + ` · elasticity ${eText(e)}`;
    const next = [{ name, items: itemsParam, k: k * 100, e, sp: spill }, ...saved.filter((s) => s.name !== name)].slice(0, 6);
    setSaved(next);
    try {
      sessionStorage.setItem(SAVED_KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
    showToast({ tone: "success", title: "Scenario saved", detail: "Find it under Saved scenarios on this tab" });
  };
  const reset = () => {
    setItemsParam(null);
    setK(null);
    setE(null);
    setSp(null);
  };

  const delta = (a: number, b: number) => (a ? (b - a) / Math.abs(a) : 0);
  const single = res.items.length === 1 ? res.items[0] : null;
  const anyHistory = res.items.some((p) => !p.noHistory);
  const below = res.items.filter((p) => {
    const r = byId.get(p.id)!;
    return r.cost != null && p.priceTo <= r.cost * (1 + k);
  });

  const sens = ELASTICITY_PRESETS.map((p) => ({ ...p, d: contributionDeltaAt(live, sc, p.value) }));
  const itemsBase = res.items.reduce<Figures>((s, p) => ({ units: s.units + p.base.units, net: s.net + p.base.net, cogs: s.cogs + p.base.cogs, contribution: s.contribution + p.base.contribution }), { units: 0, net: 0, cogs: 0, contribution: 0 });
  const itemsScen = res.items.reduce<Figures>((s, p) => ({ units: s.units + p.scen.units, net: s.net + p.scen.net, cogs: s.cogs + p.scen.cogs, contribution: s.contribution + p.scen.contribution }), { units: 0, net: 0, cogs: 0, contribution: 0 });
  const withSpill = { units: itemsScen.units + res.spill.units, net: itemsScen.net + res.spill.net, contribution: itemsScen.contribution + res.spill.contribution };

  const contribDelta = res.scen.contribution - res.base.contribution;
  const takeaway = !items.length
    ? "Add an item to project a price change."
    : !anyHistory
      ? "These items have no sales in range yet, so there is nothing to project from."
      : `${contribDelta >= 0 ? "Adds" : "Costs"} ${F.inrCompact(Math.abs(contribDelta))} of contribution over ${range.label.toLowerCase()} at elasticity ${eText(e)}${single && single.breakEven?.kind === "fall" ? `; pays off unless units fall more than ${F.pct(single.breakEven.share, 1)}` : ""}.`;

  return (
    <div className="space-y-(--adm-gap)">
      <PanelGrid>
        {/* ---------------- scenario ---------------- */}
        <Panel span={5} title="Scenario" takeaway={`Projected over ${range.label.toLowerCase()} (${F.dateRange(ctx.ds.days[range.from], ctx.ds.days[range.to])}), at today's recipes.`} sources={["APP", "CTR", "RCP"]}>
          <div className="space-y-5">
            <ul className="space-y-3">
              {items.map((i) => {
                const r = byId.get(i.id)!;
                return <ScenarioItem key={i.id} row={r} price={i.price} costChange={k} onPrice={(p) => setPrice(i.id, p)} onRemove={items.length > 1 ? () => setItems(items.filter((x) => x.id !== i.id)) : undefined} />;
              })}
            </ul>
            <Combobox
              label="Add item"
              showLabel={false}
              value={null}
              placeholder="Add item to the scenario"
              searchPlaceholder="Search items"
              onChange={(id) => {
                const r = byId.get(id);
                if (r && items.length < 6) setItems([...items, { id, price: r.price }]);
              }}
              disabled={items.length >= 6}
              groups={[{ label: "Menu items", options: available.map((r) => ({ value: r.id, label: r.name, secondary: `${F.inr(r.price)} · ${r.units ? `${F.count(r.units)} sold` : "no sales yet"}`, disabled: !r.units, reason: r.units ? undefined : "No sales in range to project from" })) }]}
              className="w-full"
            />

            <SliderField label="Ingredient cost change" value={Math.round(k * 100)} min={-20} max={30} step={1} suffix="%" format={(v) => `${v > 0 ? "+" : v < 0 ? F.MINUS : ""}${Math.abs(v)}%`} onChange={(v) => setK(String(v))} hint="Applies to the scenario items' recipe cost." />

            <div>
              <SliderField
                label={
                  <span className="inline-flex items-center gap-1">
                    Demand response (elasticity)
                    <InfoPopover def={{ name: "Elasticity", definition: "How units respond to price: units × (new price ÷ old price)^elasticity. −0.6 means a 10% price rise loses about 5.6% of units. Zero means guests don't react.", note: "An assumption you set, not a measurement" }} />
                  </span>
                }
                value={e}
                min={-2}
                max={0}
                step={0.1}
                decimals={1}
                format={(v) => (v === 0 ? "0" : `${F.MINUS}${Math.abs(v).toFixed(1)}`)}
                onChange={(v) => setE(String(Math.round(v * 10) / 10))}
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-caption text-fg-2">Preset</span>
                {ELASTICITY_PRESETS.map((p) => (
                  <button key={p.value} type="button" aria-pressed={e === p.value} onClick={() => setE(String(p.value))} className={cn("inline-flex h-7 items-center rounded-full px-2.5 text-caption font-semibold tnum", e === p.value ? "bg-primary text-on-primary" : "bg-tonal text-fg hover:bg-tonal-strong")}>
                    {p.label} {F.MINUS}
                    {Math.abs(p.value).toFixed(1)}
                  </button>
                ))}
              </div>
            </div>

            <Checkbox checked={spill} onChange={(v) => setSp(v ? "1" : null)} label="Spillover to substitutes" detail={`${F.pct(SPILL_SHARE, 0)} of units lost move to the same category's other items`} />

            {below.length > 0 && (
              <p role="alert" className="flex items-start gap-2 rounded-xs bg-danger-soft px-3 py-2 text-label text-fg">
                <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-danger" />
                {below.map((p) => p.name).join(", ")} would sell below food cost at this price.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
              <Tooltip content={changed.length ? "Writes the price through the Menu page's action, with Undo" : "No price differs from the menu yet"}>
                <Btn variant="primary" onClick={apply} disabled={!changed.length}>
                  Apply price{changed.length > 1 ? "s" : ""} to menu
                </Btn>
              </Tooltip>
              <Btn icon={RotateCcw} onClick={reset}>
                Reset
              </Btn>
              <Btn icon={Bookmark} onClick={save} disabled={!items.length}>
                Save scenario
              </Btn>
            </div>
            {saved.length > 0 && (
              <div>
                <p className="mb-1.5 text-overline text-fg-2">Saved scenarios</p>
                <ul className="space-y-1">
                  {saved.map((s) => (
                    <li key={s.name} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setItemsParam(s.items);
                          setK(String(s.k));
                          setE(String(s.e));
                          setSp(s.sp ? "1" : null);
                        }}
                        className="min-w-0 flex-1 truncate rounded-xs px-2 py-1 text-left text-label text-fg hover:bg-tonal"
                      >
                        {s.name}
                      </button>
                      <IconBtn
                        icon={X}
                        size="sm"
                        label={`Delete saved scenario ${s.name}`}
                        onClick={() => {
                          const next = saved.filter((x) => x.name !== s.name);
                          setSaved(next);
                          try {
                            sessionStorage.setItem(SAVED_KEY, JSON.stringify(next));
                          } catch {
                            /* private mode */
                          }
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Panel>

        {/* ---------------- impact ---------------- */}
        <Panel span={7} title="Impact over the selected range" takeaway={takeaway} projection sources={["APP", "CTR", "RCP"]} footnote="Projection. Demand response is an assumption you set, not a measurement. Base-price changes land on every unit; option prices are unchanged." tableToggle>
          {({ tableView }) => (
            <div className="space-y-5">
              <div className="grid grid-cols-4 gap-px overflow-hidden rounded-sm border border-hairline bg-hairline">
                <Change label="Net sales" from={F.inrCompact(res.base.net)} to={F.inrCompact(res.scen.net)} d={delta(res.base.net, res.scen.net)} good={res.scen.net >= res.base.net} />
                <Change label="Contribution" from={F.inrCompact(res.base.contribution)} to={F.inrCompact(res.scen.contribution)} d={delta(res.base.contribution, res.scen.contribution)} good={res.scen.contribution >= res.base.contribution} />
                <Change label={single ? `${single.name} units` : "Scenario units"} from={F.count(itemsBase.units)} to={F.count(Math.round(itemsScen.units))} d={delta(itemsBase.units, itemsScen.units)} good={itemsScen.units >= itemsBase.units} neutral />
                <Change label="Food cost %" from={res.fcPctFrom == null ? F.DASH : F.pct(res.fcPctFrom, 1)} to={res.fcPctTo == null ? F.DASH : F.pct(res.fcPctTo, 1)} pp={res.fcPctFrom != null && res.fcPctTo != null ? res.fcPctTo - res.fcPctFrom : null} good={(res.fcPctTo ?? 0) <= (res.fcPctFrom ?? 0)} />
              </div>

              {anyHistory && !tableView && (
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-label text-fg">Scenario items{spill ? " (with spillover)" : ""}</p>
                    <Legend
                      className="mb-0"
                      items={[
                        { key: "b", label: "Baseline", color: "var(--viz-other)", kind: "rect" },
                        { key: "s", label: "Scenario (projection)", color: "var(--viz-1)", kind: "rect", hatch: HATCH_45 },
                      ]}
                    />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-4">
                    {(
                      [
                        { key: "net", label: "Net sales", a: itemsBase.net, b: withSpill.net, fmt: F.inrCompact },
                        { key: "con", label: "Contribution", a: itemsBase.contribution, b: withSpill.contribution, fmt: F.inrCompact },
                        { key: "units", label: "Units", a: itemsBase.units, b: withSpill.units, fmt: (v: number) => F.count(Math.round(v)) },
                      ] as const
                    ).map((m) => (
                      <div key={m.key} className="min-w-0">
                        <p className="mb-1 text-caption text-fg-2">{m.label}</p>
                        <BarChart
                          orientation="h"
                          height={84}
                          sort="none"
                          valueFormat={m.fmt}
                          valueLabel={m.label}
                          ariaLabel={`${m.label}: baseline ${m.fmt(m.a)}, scenario ${m.fmt(m.b)}`}
                          data={[
                            { key: "base", label: "Baseline", value: m.a, tone: "muted" },
                            { key: "scen", label: "Scenario", value: m.b, hatch: true, note: `${signedPct(delta(m.a, m.b))} vs baseline · projection` },
                          ]}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {res.items.length > 0 && (
                <div className="overflow-hidden rounded-sm border border-hairline">
                  <table className="w-full text-label">
                    <caption className="sr-only">Projection per item</caption>
                    <thead>
                      <tr className="border-b border-hairline text-left text-overline text-fg-2">
                        <th scope="col" className="py-2 pr-2 pl-3">Item</th>
                        <th scope="col" className="px-2 text-right">Price</th>
                        <th scope="col" className="px-2 text-right">Units</th>
                        <th scope="col" className="px-2 text-right">Margin / unit</th>
                        <th scope="col" className="px-2 text-right">Contribution Δ</th>
                        <th scope="col" className="pr-3 pl-2 text-right">Break-even</th>
                      </tr>
                    </thead>
                    <tbody>
                      {res.items.map((p) => {
                        const dc = p.scen.contribution - p.base.contribution;
                        return (
                          <tr key={p.id} className="border-t border-hairline">
                            <td className="py-2 pr-2 pl-3 text-fg">{p.name}</td>
                            <td className="px-2 text-right tnum text-fg">
                              {F.inr(p.priceFrom)} → {F.inr(p.priceTo)}
                            </td>
                            <td className="px-2 text-right tnum text-fg">{p.noHistory ? F.DASH : `${F.count(p.base.units)} → ${F.count(Math.round(p.scen.units))}`}</td>
                            <td className="px-2 text-right tnum text-fg">{p.noHistory ? F.DASH : `${F.inr2(p.marginFrom)} → ${F.inr2(p.marginTo)}`}</td>
                            <td className={cn("px-2 text-right font-semibold tnum", dc < 0 ? "text-danger" : "text-fg")}>{p.noHistory ? F.DASH : F.inrCompact(dc, { signed: true })}</td>
                            <td className="pr-3 pl-2 text-right text-fg-2">{breakEvenText(p.breakEven)}</td>
                          </tr>
                        );
                      })}
                      {spill && res.spill.units !== 0 && (
                        <tr className="border-t border-hairline">
                          <td className="py-2 pr-2 pl-3 text-fg-2" colSpan={2}>
                            Spillover to substitutes
                          </td>
                          <td className="px-2 text-right tnum text-fg-2">{F.count(Math.round(res.spill.units), { signed: true })}</td>
                          <td />
                          <td className="px-2 text-right tnum text-fg-2">{F.inrCompact(res.spill.contribution, { signed: true })}</td>
                          <td />
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {anyHistory && (
                <div>
                  <p className="mb-2 text-label text-fg">Sensitivity: contribution change by demand response</p>
                  <div className="grid grid-cols-3 gap-2" role="list">
                    {sens.map((s) => (
                      <div key={s.value} role="listitem" className={cn("rounded-sm border px-3 py-2.5", Math.abs(s.value - e) < 0.05 ? "border-fg-3 bg-tonal" : "border-hairline")}>
                        <p className="text-caption text-fg-2">
                          {s.label} · {F.MINUS}
                          {Math.abs(s.value).toFixed(1)}
                          {Math.abs(s.value - e) < 0.05 && " · current"}
                        </p>
                        <p className={cn("adm-figure-sm mt-0.5", s.d < 0 ? "text-danger" : "text-fg")}>{F.inrCompact(s.d, { signed: true })}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </Panel>
      </PanelGrid>
    </div>
  );
}

function breakEvenText(b: ReturnType<typeof projectScenario>["items"][number]["breakEven"]): string {
  if (!b) return F.DASH;
  if (b.kind === "loss") return "Loses money per unit";
  if (b.kind === "none") return "No price change";
  if (b.kind === "fall") return `Pays off unless units fall > ${F.pct(b.share, 1)}`;
  return `Needs units to grow ${F.pct(b.share, 1)}`;
}

function Change({ label, from, to, d, pp, good, neutral }: { label: string; from: string; to: string; d?: number; pp?: number | null; good: boolean; neutral?: boolean }) {
  const txt = pp != null ? F.pp(pp) : d != null ? signedPct(d) : "";
  const flat = pp != null ? Math.abs(pp) < 0.0005 : Math.abs(d ?? 0) < 0.0005;
  return (
    <div className="min-w-0 bg-surface px-4 py-3">
      <p className="truncate text-label text-fg-2">{label}</p>
      <p className="mt-0.5 truncate tnum text-label text-fg-2">
        {from} <span aria-hidden>→</span>
        <span className="sr-only">to</span>
      </p>
      <p className="adm-figure-sm truncate text-fg">{to}</p>
      <p className={cn("mt-0.5 text-caption font-semibold tnum", flat || neutral ? "text-fg-2" : good ? "text-success" : "text-danger")}>{flat ? "No change" : txt}</p>
    </div>
  );
}

function ScenarioItem({ row, price, costChange, onPrice, onRemove }: { row: ItemRow; price: number; costChange: number; onPrice: (p: number) => void; onRemove?: () => void }) {
  const lo = Math.max(1, Math.floor((row.price * 0.5) / 5) * 5);
  const hi = Math.min(9999, Math.ceil((row.price * 1.5) / 5) * 5);
  const [draft, setDraft] = useState<number | null>(price);
  const last = useRef(price);
  useEffect(() => {
    if (price !== last.current) {
      last.current = price;
      setDraft(price);
    }
  }, [price]);
  const cost = row.cost != null ? row.cost * (1 + costChange) : null;
  const err = draft == null ? "Enter a price" : draft < 1 ? "Minimum ₹1" : draft > 9999 ? "Maximum ₹9,999" : null;
  const warn = !err && cost != null && draft! <= cost ? `Below cost (${F.inr2(cost)})` : null;
  return (
    <li className="rounded-sm border border-hairline p-3">
      <div className="flex items-center gap-2">
        <ItemIdentity it={row.item} size={28} sub={`Menu ${F.inr(row.price)} · cost ${row.cost != null ? F.inr2(row.cost) : "no recipe"} · ${F.count(row.units)} sold`} className="min-w-0 flex-1" />
        {onRemove && <IconBtn icon={Trash2} size="sm" label={`Remove ${row.name} from the scenario`} onClick={onRemove} />}
      </div>
      <div className="mt-3 flex items-start gap-3">
        <div className="min-w-0 flex-1 pt-6">
          <input
            type="range"
            min={lo}
            max={hi}
            step={5}
            value={Math.max(lo, Math.min(hi, draft ?? price))}
            onChange={(e) => {
              const v = Number(e.target.value);
              setDraft(v);
              onPrice(v);
            }}
            aria-label={`New price for ${row.name}`}
            aria-valuetext={F.inr(draft ?? price)}
            className="w-full accent-primary"
          />
          <div className="flex justify-between text-caption text-fg-2 tnum">
            <span>{F.inr(lo)}</span>
            <span>now {F.inr(row.price)}</span>
            <span>{F.inr(hi)}</span>
          </div>
        </div>
        <NumberField
          label="New price"
          prefix="₹"
          value={draft}
          min={1}
          max={9999}
          error={err ?? warn}
          className="w-32"
          onChange={(v) => {
            setDraft(v);
            if (v != null && v >= 1 && v <= 9999) onPrice(v);
          }}
        />
      </div>
      {price !== row.price && !err && (
        <p className="mt-1 text-caption text-fg-2">
          {price > row.price ? "+" : F.MINUS}
          {F.inr(Math.abs(price - row.price))} ({signedPct((price - row.price) / row.price)}) on the menu price
        </p>
      )}
    </li>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  decimals = 0,
  suffix,
  format,
  hint,
  onChange,
}: {
  label: React.ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  suffix?: string;
  format: (v: number) => string;
  hint?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-label text-fg">{label}</span>
        <span className="text-label font-semibold tnum text-fg">{format(value)}</span>
      </div>
      <div className="flex items-center gap-3">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={typeof label === "string" ? label : "Value"} aria-valuetext={format(value)} className="min-w-0 flex-1 accent-primary" />
        <NumberField label="Exact value" hideLabel value={value} onChange={(v) => v != null && v >= min && v <= max && onChange(v)} min={min} max={max} step={step} decimals={decimals} suffix={suffix} size="sm" className="w-24" />
      </div>
      {hint && <p className="mt-1 text-caption text-fg-2">{hint}</p>}
    </div>
  );
}

