/* /admin/_kit: UI kit gallery. Every admin UI component with realistic back-office content.
   Sample figures here are illustrative fixtures for the kit, not dataset output. */
import { useMemo, useState } from "react";
import { Clapperboard, Copy, Inbox, Pause, Pencil, Popcorn, Trash2 } from "lucide-react";
import { PRODUCTS, CATEGORIES } from "@/data/products";
import { MOVIES } from "@/data/movies";
import { Switch } from "@/components/ui/Switch";
import type { Delta } from "../metrics/types";
import { inr, inrCompact, mss, pct, pp, count, inr2 } from "../metrics/format";
import {
  Badge,
  Banner,
  Checkbox,
  Combobox,
  ConfirmDialog,
  DataTable,
  DeltaText,
  Drawer,
  EmptyState,
  IconBtn,
  InfoPopover,
  InlineEdit,
  Kbd,
  KpiRow,
  KpiSkeleton,
  KpiTile,
  Menu,
  MultiSelect,
  NumberField,
  PageHeader,
  Panel,
  PanelGrid,
  PanelSkeleton,
  Popover,
  SearchField,
  Select,
  SourceBadges,
  StatusLabel,
  TableSkeleton,
  TabPanel,
  Tabs,
  ToastHost,
  Tooltip,
  type Column,
} from "../ui";
import { showToast } from "../state/toast";

/* ---------- fixtures ---------- */

function d(cur: number, prev: number, kind: "inr" | "pct" | "count" | "dur", direction: "up" | "down" | "neutral" = "up"): Delta {
  const abs = cur - prev;
  const rel = prev ? abs / Math.abs(prev) : null;
  const tiny = kind === "pct" ? Math.abs(abs) < 0.002 : rel != null && Math.abs(rel) < 0.005;
  const dir = tiny ? "flat" : abs > 0 ? "up" : "down";
  const tone = tiny || direction === "neutral" ? "neutral" : (abs > 0) === (direction === "up") ? "good" : "bad";
  const text =
    kind === "pct"
      ? pp(abs)
      : kind === "dur"
        ? mss(abs, { signed: true })
        : kind === "inr"
          ? `${inrCompact(abs, { signed: true })} (${pct(rel ?? 0, 1, { signed: true })})`
          : `${count(abs, { signed: true })} (${pct(rel ?? 0, 1, { signed: true })})`;
  return { cur, prev, abs, rel, mode: kind === "pct" ? "pp" : kind === "dur" ? "duration" : "abs", dir, tone, noChange: tiny, text };
}

function wave(n: number, base: number, amp: number, seed: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    const wd = (i + seed) % 7;
    const weekend = wd === 5 ? 1.35 : wd === 6 ? 1.55 : wd === 0 ? 1.45 : wd === 2 ? 0.8 : 1;
    return Math.round(base * weekend + amp * Math.sin((i + seed) * 1.7) + (i * amp) / 20);
  });
}

const PERIOD = "vs 13 Oct – 9 Nov";

interface ItemRow {
  id: string;
  name: string;
  category: string;
  veg: boolean;
  price: number;
  cost: number;
  units: number;
  net: number;
  mix: number;
  delta: Delta;
  cls: "Star" | "Plowhorse" | "Puzzle" | "Dog";
  available: boolean;
}

function buildItems(): ItemRow[] {
  const costPct: Record<string, number> = { combos: 0.22, popcorn: 0.17, snacks: 0.38, beverages: 0.19, desserts: 0.33 };
  const rows = PRODUCTS.map((p, i) => {
    const units = Math.round((p.category === "combos" ? 2100 : p.category === "popcorn" ? 1500 : 700) * (1 - (i % 5) * 0.12) + (i * 37) % 210);
    const avail = p.available;
    const u = avail ? units : 0;
    const cost = Math.round(p.basePrice * (costPct[p.category] + ((i * 7) % 9) / 100) * 100) / 100;
    return { p, u, cost };
  });
  const totalNet = rows.reduce((s, r) => s + r.u * r.p.basePrice * 1.08, 0);
  const avgUnits = rows.reduce((s, r) => s + r.u, 0) / rows.length;
  return rows.map(({ p, u, cost }, i) => {
    const net = Math.round(u * p.basePrice * 1.08);
    const margin = p.basePrice - cost;
    const popular = u / avgUnits >= 0.7;
    const high = margin / p.basePrice >= 0.7;
    return {
      id: p.id,
      name: p.name,
      category: CATEGORIES.find((c) => c.id === p.category)?.label ?? p.category,
      veg: p.veg,
      price: p.basePrice,
      cost,
      units: u,
      net,
      mix: net / totalNet,
      delta: d(net, Math.round(net / (1 + (((i * 13) % 17) - 6) / 100)), "inr"),
      cls: popular && high ? "Star" : popular ? "Plowhorse" : high ? "Puzzle" : "Dog",
      available: p.available,
    } as ItemRow;
  });
}

const METRIC_GROUPS = [
  {
    label: "Per-head",
    options: [
      { value: "sph", label: "Spend per head", secondary: "₹ · net sales ÷ admits", trailing: <SourceBadges sources={["APP", "CTR", "BO"]} /> },
      { value: "strike_rate", label: "Strike rate", secondary: "% · guests covered ÷ admits", trailing: <SourceBadges sources={["APP", "CTR", "BO"]} /> },
    ],
  },
  {
    label: "Operations",
    options: [
      { value: "fulfil_time", label: "Order-to-hand time", secondary: "m:ss · median", trailing: <SourceBadges sources={["CTR"]} /> },
      { value: "served_in_interval", label: "Served before interval ends", secondary: "%", trailing: <SourceBadges sources={["CTR", "BO"]} /> },
    ],
  },
  {
    label: "CV",
    options: [
      { value: "queue_wait_p90", label: "Queue wait p90", disabled: true, reason: "Queue wait isn't measured per item", trailing: <SourceBadges sources={["CV"]} /> },
      { value: "lobby_dwell_pre", label: "Pre-show lobby dwell", disabled: true, reason: "Lobby dwell is measured per show, not per item", trailing: <SourceBadges sources={["CV", "BO"]} /> },
    ],
  },
  {
    label: "Menu",
    options: [
      { value: "interval_fit", label: "Interval fit", secondary: "₹/min · margin per kitchen minute", trailing: <SourceBadges sources={["RCP"]} /> },
      { value: "food_cost_pct", label: "Food cost %", secondary: "% of net price", trailing: <SourceBadges sources={["RCP"]} /> },
    ],
  },
];

/* ---------- sections ---------- */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-title-3 text-fg">{title}</h2>
      {children}
    </section>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 text-overline text-fg-2">{children}</p>;
}

export function UiGallery({ withToastHost = true }: { withToastHost?: boolean }) {
  const [items, setItems] = useState(buildItems);
  const [edited, setEdited] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string[]>([]);
  const [drawer, setDrawer] = useState<ItemRow | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [compare, setCompare] = useState<"prev" | "4w" | "none">("prev");
  const [screens, setScreens] = useState<string[]>([]);
  const [movies, setMovies] = useState<string[]>(["kalki-2898-ad"]);
  const [channels, setChannels] = useState<string[]>([]);
  const [metric, setMetric] = useState<string | null>("sph");
  const [q, setQ] = useState("");
  const [price, setPrice] = useState<number | null>(12000);
  const [tab, setTab] = useState<"recipes" | "matrix" | "whatif">("recipes");
  const [check, setCheck] = useState(true);
  const [popOpen, setPopOpen] = useState(false);
  const [name, setName] = useState("Classic Popcorn Combo");

  const setItemPrice = (id: string, next: number) => {
    const prev = items.find((r) => r.id === id);
    if (!prev) return;
    setItems((rs) => rs.map((r) => (r.id === id ? { ...r, price: next } : r)));
    setEdited((s) => new Set(s).add(id));
    showToast({
      tone: "success",
      title: `${prev.name}: ${inr(prev.price)} → ${inr(next)}`,
      detail: "Margin, food cost % and class updated",
      action: {
        label: "Undo",
        onAction: () => {
          setItems((rs) => rs.map((r) => (r.id === id ? { ...r, price: prev.price } : r)));
          setEdited((s) => {
            const n = new Set(s);
            n.delete(id);
            return n;
          });
        },
      },
    });
  };

  const columns = useMemo<Column<ItemRow>[]>(
    () => [
      {
        key: "name",
        header: "Item",
        sticky: true,
        width: "15rem",
        truncate: false,
        value: (r) => r.name,
        render: (r) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <span aria-label={r.veg ? "Veg" : "Non-veg"} className={`flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border ${r.veg ? "border-success" : "border-danger"}`}>
              <span className={`size-1.5 rounded-full ${r.veg ? "bg-success" : "bg-danger"}`} />
            </span>
            <span className="truncate font-medium text-fg">{r.name}</span>
            {!r.available && <Badge tone="outline" className="shrink-0">Unavailable</Badge>}
          </span>
        ),
      },
      { key: "category", header: "Category", value: (r) => r.category, width: "9rem" },
      {
        key: "price",
        header: "Price",
        unit: "₹",
        numeric: true,
        width: "8rem",
        value: (r) => r.price,
        render: (r) => (
          <InlineEdit
            value={r.price}
            label={`Price of ${r.name}`}
            prefix="₹"
            min={1}
            max={9999}
            format={(v) => inr(Number(v))}
            edited={edited.has(r.id)}
            validate={(v) => (Number(v) <= r.cost ? `Below cost (${inr2(r.cost)})` : null)}
            onCommit={(v) => setItemPrice(r.id, Number(v))}
          />
        ),
        total: "—",
      },
      { key: "cost", header: "Cost", unit: "₹", numeric: true, value: (r) => r.cost, format: (v) => inr2(Number(v)), width: "6rem" },
      {
        key: "units",
        header: "Units",
        numeric: true,
        value: (r) => r.units,
        width: "7rem",
        total: (rows) => count(rows.reduce((s, r) => s + r.units, 0)),
      },
      {
        key: "net",
        header: "Net sales",
        unit: "₹",
        numeric: true,
        width: "11rem",
        value: (r) => r.net,
        format: (v) => inrCompact(Number(v)),
        inlineBar: {},
        total: (rows) => inrCompact(rows.reduce((s, r) => s + r.net, 0)),
      },
      { key: "mix", header: "Mix", unit: "%", numeric: true, value: (r) => r.mix, format: (v) => pct(Number(v)), width: "5.5rem" },
      {
        key: "margin",
        header: "Margin",
        unit: "%",
        numeric: true,
        width: "6.5rem",
        value: (r) => (r.price - r.cost) / r.price,
        format: (v) => pct(Number(v)),
      },
      { key: "delta", header: "Δ vs prev", numeric: true, width: "8rem", delta: (r) => r.delta },
      {
        key: "cls",
        header: "Class",
        value: (r) => r.cls,
        width: "7.5rem",
        render: (r) => <Badge tone={r.cls === "Star" ? "accent" : "neutral"}>{r.cls}</Badge>,
      },
      {
        key: "available",
        header: "Available",
        align: "center",
        width: "6.5rem",
        sortable: false,
        hideable: false,
        render: (r) => (
          <span onClick={(e) => e.stopPropagation()} className="inline-flex">
            <Switch
              checked={r.available}
              label={`${r.name} available`}
              onChange={(v) => setItems((rs) => rs.map((x) => (x.id === r.id ? { ...x, available: v } : x)))}
            />
          </span>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [edited, items],
  );

  const sales = wave(28, 118000, 9000, 3);

  return (
    <div id="ui-gallery" className="space-y-12">
      {withToastHost && <ToastHost />}

      <Section title="KPI tiles">
        <KpiRow label="Period health">
          <KpiTile
            label="Net sales"
            value={inrCompact(3_480_000)}
            delta={d(3_480_000, 3_276_000, "inr")}
            period={PERIOD}
            spark={sales}
            sources={["APP", "CTR"]}
            definition={{ name: "Net sales", definition: "Item revenue after discounts, before GST and the seat-delivery fee.", formula: "Σ item revenue − discounts" }}
            to="/admin/sales"
          />
          <KpiTile
            label="Spend per head"
            value={inr(104)}
            delta={d(104, 101, "inr")}
            period={PERIOD}
            bullet={{ value: 104, target: 110, compare: 101, format: (v) => inr(v) }}
            sources={["BO", "APP", "CTR"]}
            definition={{ name: "Spend per head (SPH)", definition: "Net sales divided by admits for shows in scope.", formula: "net_sales ÷ admits" }}
          />
          <KpiTile
            label="Served in interval"
            value={pct(0.934)}
            delta={d(0.934, 0.946, "pct")}
            period={PERIOD}
            spark={wave(28, 93, 2, 5).map((v) => v / 100)}
            status={<StatusLabel severity="warning" variant="chip" size="sm">Below 95%</StatusLabel>}
            sources={["CTR", "BO"]}
            onClick={() => showToast({ tone: "neutral", title: "Opens Operations with these filters" })}
          />
          <KpiTile
            label="Order-to-hand"
            value={mss(372_000)}
            secondary={{ label: "p90", value: mss(700_000) }}
            delta={d(372_000, 384_000, "dur", "down")}
            period={PERIOD}
            spark={wave(28, 370, 14, 1)}
            sources={["CTR"]}
          />
          <KpiTile label="Average rating" value="4.42 ★" na="n/a for walk-up: walk-up orders aren't rated" sources={["APP"]} />
          <KpiTile label="Orders today" value={count(284)} delta={d(284, 272, "count")} period="vs usual Fri to 7:42 PM" spark={wave(24, 12, 6, 0)} live sources={["APP", "CTR"]} />
        </KpiRow>
        <KpiRow>
          <KpiTile label="Contribution margin" value={pct(0.681)} delta={d(0.681, 0.681, "pct")} period={PERIOD} spark={wave(28, 68, 1, 4)} />
          <KpiTile label="Sales lost to the queue" value={inrCompact(41_200)} delta={d(41_200, 52_900, "inr", "down")} period={PERIOD} estimate spark={wave(28, 1400, 300, 6)} sources={["CV", "CTR"]} />
          <KpiTile label="Discounts given" value={inrCompact(62_100)} delta={d(62_100, 55_800, "inr", "neutral")} period={PERIOD} spark={wave(28, 2200, 300, 2)} />
          <KpiTile label="Loading" value="" loading />
          <KpiSkeleton />
          <KpiTile label="Footfall" value={count(31_420)} delta={null} spark={wave(28, 1120, 90, 2)} sources={["CV"]} />
        </KpiRow>
      </Section>

      <Section title="Panels">
        <PanelGrid>
          <Panel
            span={8}
            id="kit-panel-table"
            title="Net sales by category"
            takeaway="Combos carry 46% of sales; snacks grew fastest, up 9.1% on the previous 28 days."
            sources={["APP", "CTR"]}
            controls={
              <Select
                label="Show"
                showLabel={false}
                value="day"
                onChange={() => undefined}
                options={[
                  { value: "day", label: "Day" },
                  { value: "week", label: "Week" },
                ]}
              />
            }
            csv={() => ({ filename: "net-sales-by-category", rows: [["Category", "Net sales"], ...CATEGORIES.map((c, i) => [c.label, 400000 + i * 70000])] })}
            exploreHref="/admin/explore?ex.mode=breakdown&ex.y=net_sales&ex.by=category"
            footnote="n = 8,412 orders · Margins at today's menu"
          >
            {({ tableView }) =>
              tableView ? (
                <table className="w-full text-body">
                  <tbody>
                    {CATEGORIES.map((c, i) => (
                      <tr key={c.id} className="border-b border-hairline">
                        <td className="py-2 text-fg">{c.label}</td>
                        <td className="py-2 text-right tnum text-fg">{inrCompact(1_600_000 - i * 260_000)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="adm-plot-well space-y-2.5 p-3">
                  {CATEGORIES.map((c, i) => (
                    <div key={c.id} className="flex items-center gap-3">
                      <span className="w-36 shrink-0 text-label text-fg-2">{c.label}</span>
                      <span className="h-3 rounded-r-[4px] bg-viz-1" style={{ width: `${70 - i * 12}%` }} />
                      <span className="text-label tnum text-fg">{inrCompact(1_600_000 - i * 260_000)}</span>
                    </div>
                  ))}
                </div>
              )
            }
          </Panel>
          <Panel span={4} title="Sales lost to the queue" takeaway="Most of it falls in Saturday's 9 PM intervals." sources={["CV", "CTR"]} estimate preview footnote="Simulated preview: CV numbers aren't measurements yet.">
            <p className="adm-figure text-fg">{inrCompact(41_200)}</p>
            <p className="mt-1 text-label text-fg-2">≈ 96 abandoned parties × strike-weighted AOV</p>
          </Panel>
          <Panel span={6} title="Stock-outs" takeaway="Nothing ran out in this range." empty onClearFilters={() => showToast({ tone: "neutral", title: "Filters cleared" })} bodyHeight={160} />
          <Panel span={6} title="Loading panel" loading bodyHeight={160} />
        </PanelGrid>
        <PanelGrid>
          <PanelSkeleton className="col-span-12" height={120} />
        </PanelGrid>
      </Section>

      <Section title="Data table">
        <Panel title="Menu items" takeaway="18 items · 17 available · Loaded Cheese Fries is over its food-cost target" sources={["APP", "CTR", "RCP"]} flush>
          <DataTable<ItemRow>
            label="Menu items"
            rows={items}
            columns={columns}
            rowKey={(r) => r.id}
            itemLabel={["item", "items"]}
            search={{ placeholder: "Search items" }}
            selectable
            selected={selected}
            onSelectedChange={setSelected}
            bulkActions={(keys, clear) => (
              <>
                <button
                  type="button"
                  className="inline-flex h-8 items-center rounded-full px-3 text-label text-fg hover:bg-tonal"
                  onClick={() => {
                    setItems((rs) => rs.map((r) => (keys.includes(r.id) ? { ...r, available: false } : r)));
                    showToast({ tone: "success", title: `${keys.length} items set unavailable`, action: { label: "Undo", onAction: () => undefined } });
                    clear();
                  }}
                >
                  Set unavailable
                </button>
                <button type="button" className="inline-flex h-8 items-center rounded-full px-3 text-label text-fg hover:bg-tonal">
                  Change price by %
                </button>
              </>
            )}
            onRowClick={(r) => setDrawer(r)}
            activeKey={drawer?.id ?? null}
            rowDimmed={(r) => !r.available}
            totalRow
            defaultSort={{ key: "net", dir: "desc" }}
            csvFilename="menu-items"
          />
        </Panel>
        <Panel title="Empty table and skeleton" flush>
          <DataTable<ItemRow> label="Shows" rows={[]} columns={columns.slice(0, 4)} rowKey={(r) => r.id} itemLabel={["show", "shows"]} empty={{ title: "No shows match these filters", action: { label: "Clear filters", onClick: () => undefined } }} />
          <div className="px-(--adm-card-pad) pt-4">
            <TableSkeleton rows={3} cols={5} />
          </div>
        </Panel>
      </Section>

      <Section title="Controls">
        <div className="grid grid-cols-3 gap-6 rounded-md border border-hairline bg-surface p-5">
          <div>
            <Label>Select · MultiSelect</Label>
            <div className="flex flex-wrap gap-2">
              <Select
                label="Compare to"
                value={compare}
                onChange={setCompare}
                active={compare !== "prev"}
                options={[
                  { value: "prev", label: "Previous period", detail: "13 Oct – 9 Nov" },
                  { value: "4w", label: "Same days 4 weeks earlier", detail: "13 Oct – 9 Nov" },
                  { value: "none", label: "None" },
                ]}
              />
              <MultiSelect
                label="Screen"
                allLabel="All screens"
                value={screens}
                onChange={setScreens}
                summarize={(s) => (s.length <= 2 ? s.map((o) => o.label.replace("Screen ", "S")).join(", ") : `${s.length} screens`)}
                options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: `Screen ${n}`, detail: `${[240, 180, 140, 120][n - 1]} seats` }))}
              />
              <MultiSelect
                label="Movie"
                allLabel="All films"
                value={movies}
                onChange={setMovies}
                options={[...MOVIES.map((m) => ({ value: m.id, label: m.title })), { value: "earlier", label: "Earlier titles" }]}
              />
              <MultiSelect
                label="Channel"
                allLabel="All channels"
                value={channels}
                onChange={setChannels}
                options={[
                  { value: "app-seat", label: "App · seat delivery" },
                  { value: "app-pickup", label: "App · pickup" },
                  { value: "walkup", label: "Walk-up" },
                ]}
              />
            </div>
          </div>
          <div>
            <Label>Combobox (grouped, disabled with reasons)</Label>
            <Combobox label="Y" value={metric} onChange={setMetric} groups={METRIC_GROUPS} searchPlaceholder="Search metrics" className="w-72" />
            <Label>
              <span className="mt-4 block">Search · Kbd</span>
            </Label>
            <div className="flex items-center gap-3">
              <SearchField value={q} onChange={setQ} label="Search items, shows, codes" shortcut="/" className="w-72 min-w-0 shrink" />
              <span className="shrink-0 text-caption whitespace-nowrap text-fg-2">
                Go to <Kbd>⌘K</Kbd>
              </span>
            </div>
          </div>
          <div className="space-y-3">
            <Label>NumberField · InlineEdit · Checkbox</Label>
            <NumberField label="Monthly net-sales target" prefix="₹" value={price} onChange={setPrice} min={1} max={9999} hint="Price rejects letters and values over ₹9,999" className="w-64" />
            <div className="flex items-center gap-2 text-body text-fg">
              Item name:
              <InlineEdit kind="text" value={name} label="Item name" align="left" onCommit={(v) => setName(String(v))} edited={name !== "Classic Popcorn Combo"} />
            </div>
            <Checkbox checked={check} onChange={setCheck} label="Trend line" detail="Least squares, r shown when n ≥ 8" />
          </div>
          <div>
            <Label>Tabs</Label>
            <Tabs
              idBase="kit-tabs"
              label="Recipes and costing"
              value={tab}
              onChange={setTab}
              tabs={[
                { value: "recipes", label: "Recipes" },
                { value: "matrix", label: "Menu engineering", count: 18 },
                { value: "whatif", label: "What-if pricing" },
              ]}
            />
            <TabPanel idBase="kit-tabs" value={tab} className="pt-3 text-body text-fg-2">
              {tab === "recipes" ? "Ingredient costs and recipes per item." : tab === "matrix" ? "Popularity against margin, every item labelled." : "Test a price before applying it."}
            </TabPanel>
          </div>
          <div>
            <Label>Popover · Menu · Tooltip · Info</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Popover
                open={popOpen}
                onOpenChange={setPopOpen}
                label="Back at"
                className="w-80 p-4"
                trigger={(p) => (
                  <button type="button" {...p} className="inline-flex h-9 items-center rounded-full border border-hairline px-4 text-label whitespace-nowrap text-fg hover:bg-tonal">
                    Mark unavailable
                  </button>
                )}
              >
                <p className="text-label text-fg">Chicken Hot Dog: back at</p>
                <p className="mt-1 text-caption text-fg-2">Optional. The guest app shows “Back at” on the card.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["8:30 PM", "9:00 PM", "Tomorrow"].map((t) => (
                    <button key={t} type="button" onClick={() => setPopOpen(false)} className="inline-flex h-8 items-center whitespace-nowrap rounded-full bg-tonal px-3 text-label text-fg hover:bg-tonal-strong">
                      {t}
                    </button>
                  ))}
                </div>
              </Popover>
              <Menu
                label="Discount actions"
                items={[
                  { key: "edit", label: "Edit", icon: Pencil, onSelect: () => undefined },
                  { key: "dup", label: "Duplicate", icon: Copy, onSelect: () => undefined },
                  { key: "pause", label: "Pause", icon: Pause, onSelect: () => undefined },
                  { kind: "separator", key: "s" },
                  { key: "end", label: "End now", icon: Trash2, danger: true, onSelect: () => setConfirm(true) },
                  { key: "del", label: "Delete", icon: Trash2, disabled: true, reason: "Codes with redemptions can't be deleted" },
                ]}
                trigger={(p) => (
                  <button type="button" {...p} className="inline-flex h-9 items-center rounded-full border border-hairline px-4 text-label whitespace-nowrap text-fg hover:bg-tonal">
                    ALLU10 actions
                  </button>
                )}
              />
              <Tooltip content="Last sync 19:38 · 2,412 orders today">
                <IconBtn icon={Clapperboard} label="Box-office feed" variant="outline" />
              </Tooltip>
              <InfoPopover
                def={{
                  name: "Interval fit",
                  definition: "Contribution earned per minute of kitchen time; what matters in a 15-minute interval.",
                  formula: "unit_margin ÷ prepMinutes",
                  sources: ["RCP"],
                }}
              />
            </div>
          </div>
          <div>
            <Label>Badges · sources · deltas</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">New</Badge>
              <Badge>Soon</Badge>
              <Badge tone="outline" dashed>
                Projection
              </Badge>
              <Badge tone="success">Active</Badge>
              <Badge tone="danger">Ended</Badge>
              <SourceBadges sources={["APP", "CTR", "BO", "CV", "RCP", "CFG"]} />
            </div>
            <div className="mt-3 flex flex-col gap-1">
              <DeltaText delta={d(104, 101, "inr")} period={PERIOD} />
              <DeltaText delta={d(0.934, 0.946, "pct")} period={PERIOD} />
              <DeltaText delta={d(41_200, 52_900, "inr", "down")} period={PERIOD} />
              <DeltaText delta={d(0.681, 0.681, "pct")} period={PERIOD} />
            </div>
          </div>
        </div>
      </Section>

      <Section title="Feedback">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Banner tone="preview" title="Preview:">
              computer-vision data on this page is simulated until the camera feed goes live. Shapes and relationships are representative; numbers are not measurements.
            </Banner>
            <Banner tone="soon">Inventory is a preview. Stock levels here are projected from recipes and sales, not counted.</Banner>
            <Banner tone="info" action={{ label: "Open Guests", onClick: () => undefined }}>
              Guest metrics come from the app; walk-up sales have no guest identity.
            </Banner>
            <Banner tone="warning" title="Box-office feed unreachable since 18:10;" action={{ label: "Retry", onClick: () => undefined }}>
              showing last known timings.
            </Banner>
            <Banner tone="danger" onDismiss={() => undefined}>
              Screen 2 · Devara 5:00 PM: 22% of interval orders were served after the interval ended.
            </Banner>
            <Banner tone="success">All 13 shows synced with the box office.</Banner>
          </div>
          <div className="space-y-4 rounded-md border border-hairline bg-surface p-5">
            <div className="flex flex-wrap gap-4">
              <StatusLabel severity="critical" />
              <StatusLabel severity="serious" />
              <StatusLabel severity="warning" />
              <StatusLabel severity="ok">On target</StatusLabel>
              <StatusLabel severity="info">Scheduled</StatusLabel>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusLabel severity="critical" variant="chip" />
              <StatusLabel severity="serious" variant="chip" />
              <StatusLabel severity="warning" variant="chip">Low</StatusLabel>
              <StatusLabel severity="ok" variant="chip">OK</StatusLabel>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-label text-on-primary"
                onClick={() =>
                  showToast({
                    tone: "success",
                    title: "Cheese sauce ₹0.42 → ₹0.48 / g",
                    detail: "4 recipes, 2 combos updated",
                    action: { label: "Undo", onAction: () => showToast({ tone: "neutral", title: "Cheese sauce back to ₹0.42 / g" }) },
                  })
                }
              >
                Toast with Undo
              </button>
              <button type="button" className="inline-flex h-9 items-center rounded-full border border-hairline px-4 text-label text-fg" onClick={() => showToast({ tone: "neutral", title: "Link copied" })}>
                Neutral toast
              </button>
              <button type="button" className="inline-flex h-9 items-center rounded-full border border-hairline px-4 text-label text-fg" onClick={() => showToast({ tone: "error", title: "Couldn't save", detail: "Price must be ₹9,999 or less" })}>
                Error toast
              </button>
              <button type="button" className="inline-flex h-9 items-center rounded-full bg-danger-soft px-4 text-label text-danger" onClick={() => setConfirm(true)}>
                Reset demo data…
              </button>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Headers and empty states">
        <div className="rounded-md border border-hairline bg-surface p-5">
          <PageHeader
            back={{ to: "/admin/discounts", label: "Discounts" }}
            title="ALLU10 · 10% off up to ₹150"
            meta={
              <>
                <StatusLabel severity="ok" size="sm">Active</StatusLabel>
                <span>Listed in Offers</span>
                <span>Since 13 Sep</span>
              </>
            }
            actions={
              <>
                <button type="button" className="inline-flex h-9 items-center rounded-full border border-hairline px-4 text-label whitespace-nowrap text-fg hover:bg-tonal">
                  Pause
                </button>
                <button type="button" className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-label text-on-primary">
                  Edit
                </button>
              </>
            }
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-md border border-hairline bg-surface">
            <EmptyState icon={Inbox} title="All clear." body="No rule has been breached in this range." action={{ label: "Adjust thresholds", onClick: () => undefined }} />
          </div>
          <div className="rounded-md border border-hairline bg-surface">
            <EmptyState size="panel" icon={Popcorn} title="No recipe yet" body="Add ingredients to see food cost and margin for this item." action={{ label: "Create recipe", onClick: () => undefined }} />
          </div>
        </div>
      </Section>

      <Drawer
        open={!!drawer}
        onClose={() => setDrawer(null)}
        title={drawer?.name ?? ""}
        subtitle={drawer ? `${drawer.category} · ${inr(drawer.price)} · ${drawer.cls}` : undefined}
        width={560}
        actions={<IconBtn icon={Pencil} label="Edit in Menu" />}
        headerExtra={
          <Tabs
            idBase="kit-drawer"
            label="Item"
            value="details"
            onChange={() => undefined}
            size="sm"
            tabs={[
              { value: "details", label: "Details" },
              { value: "options", label: "Options" },
              { value: "performance", label: "Performance" },
              { value: "costing", label: "Costing" },
            ]}
          />
        }
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDrawer(null)} className="inline-flex h-9 items-center rounded-full border border-hairline px-4 text-label whitespace-nowrap text-fg hover:bg-tonal">
              Close
            </button>
            <button type="button" className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-label text-on-primary">
              Open recipe
            </button>
          </div>
        }
      >
        {drawer && (
          <div className="space-y-5">
            <KpiRow>
              <KpiTile label="Units" value={count(drawer.units)} spark={wave(28, drawer.units / 28, 8, 2)} />
              <KpiTile label="Net sales" value={inrCompact(drawer.net)} delta={drawer.delta} period="vs prev 28 days" />
            </KpiRow>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-body">
              <dt className="text-fg-2">Food cost</dt>
              <dd className="text-right tnum text-fg">{inr2(drawer.cost)}</dd>
              <dt className="text-fg-2">Margin per unit</dt>
              <dd className="text-right tnum text-fg">{inr2(drawer.price - drawer.cost)}</dd>
              <dt className="text-fg-2">Sales mix</dt>
              <dd className="text-right tnum text-fg">{pct(drawer.mix)}</dd>
            </dl>
            <NumberField label="Prep minutes" value={5} onChange={() => undefined} suffix="min" min={1} max={30} className="w-40" />
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirm}
        destructive
        title="Reset demo data?"
        body="This clears every Manage edit: prices, recipes, discounts and show overrides. Reports go back to the seeded dataset."
        confirmLabel="Reset"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          showToast({ tone: "success", title: "Demo data reset" });
        }}
      />
    </div>
  );
}
