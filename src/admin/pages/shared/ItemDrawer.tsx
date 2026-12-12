/* Item performance drawer (plan §4.2), 480px. Opened from any item row or mark:
   <ItemDrawer productId={id} onClose={() => setId(null)} />.
   Headline figures come from the same item breakdowns the Sales Items table and Menu use, so they
   agree to the rupee; the shape panels (28-day units, hour of day, channel, options, bought with)
   scan the order lines in range, live-overlay aware. */
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { CookingPot, PencilLine, Star } from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import type { Product } from "@/types";
import { cn } from "@/lib/cn";
import { BarChart, SegmentedBar, Sparkline } from "../../charts";
import { Badge, DeltaText, Drawer, EmptyState } from "../../ui";
import { CATEGORY_LABEL, CHANNELS, optionBitsFor } from "../../data/entities";
import type { CatalogItem } from "../../data/types";
import { useAdminData, useBreakdown } from "../../metrics/hooks";
import type { MetricCtx } from "../../metrics/context";
import type { Delta, Filters } from "../../metrics/types";
import { meClassLabel } from "../../metrics/registry";
import * as F from "../../metrics/format";
import { useAdminHref } from "../overview/common/links";

export interface ItemDrawerProps {
  /** Catalog product id; null = closed. */
  productId: string | null;
  onClose: () => void;
}

const CLASS_HINT: Record<string, string> = {
  Star: "Popular and high margin: feature it",
  Plowhorse: "Popular, lower margin: look at price or recipe",
  Puzzle: "High margin, less popular: promote it",
  Dog: "Neither popular nor profitable: fix or drop",
};

interface ItemScan {
  /** Units per day for the 28 days ending on the range's last day. */
  daily: { day: number; units: number }[];
  byHour: number[];
  byChannel: Record<string, number>;
  /** Units per option key ("group:option"). */
  options: Map<string, number>;
  /** Orders that contained the item, and partner-product counts among them. */
  orders: number;
  partners: Map<number, number>;
  units: number;
}

function scanItem(ctx: MetricCtx, f: Filters, pIdx: number): ItemScan {
  const { ds, live } = ctx;
  const last = Math.min(f.to, ds.today);
  const first28 = Math.max(0, last - 27);
  const daily = Array.from({ length: last - first28 + 1 }, (_, i) => ({ day: first28 + i, units: 0 }));
  const byHour = new Array<number>(16).fill(0);
  const byChannel: Record<string, number> = {};
  const options = new Map<string, number>();
  const partners = new Map<number, number>();
  let orders = 0;
  let units = 0;
  const lineAt = (li: number) => {
    if (live && li >= live.lineFrom) {
      const j = li - live.lineFrom;
      return { p: live.lineProduct[j], q: live.lineQty[j], m: live.lineMask[j] };
    }
    const l = ds.lines[li];
    return { p: l.productIdx, q: l.quantity, m: l.optionMask };
  };
  const passes = (showIdx: number, channel: string) => {
    const sh = ds.shows[showIdx];
    if (f.screens.length && !f.screens.includes(sh.screen)) return false;
    if (f.movies.length && !f.movies.includes(sh.movieId)) return false;
    if (f.channels.length && !f.channels.includes(channel as never)) return false;
    return true;
  };
  for (let d = Math.min(first28, f.from); d <= last; d++) {
    const inRange = d >= f.from;
    const in28 = d >= first28;
    for (let i = ds.index.ordersByDayStart[d]; i < ds.index.ordersByDayStart[d + 1]; i++) {
      const o = ds.orders[i];
      if (o.placedAt > ctx.now) break;
      if (o.cancelledAt != null || !passes(o.showIdx, o.channel)) continue;
      let q = 0;
      for (let li = o.lineStart; li < o.lineStart + o.lineCount; li++) {
        const L = lineAt(li);
        if (L.p === pIdx) {
          q += L.q;
          if (inRange) {
            const bits = optionBitsFor(ctx.catalog[pIdx].product);
            for (const b of bits) if (L.m & (1 << b.bit)) options.set(b.key, (options.get(b.key) ?? 0) + L.q);
          }
        }
      }
      if (!q) continue;
      if (in28) daily[d - first28].units += q;
      if (!inRange) continue;
      units += q;
      orders++;
      byChannel[o.channel] = (byChannel[o.channel] ?? 0) + q;
      const h = Math.floor((o.placedAt - ds.dayStart[d]) / 3_600_000) - 10;
      if (h >= 0 && h < 16) byHour[h] += q;
      const seen = new Set<number>();
      for (let li = o.lineStart; li < o.lineStart + o.lineCount; li++) {
        const L = lineAt(li);
        if (L.p !== pIdx && !seen.has(L.p)) {
          seen.add(L.p);
          partners.set(L.p, (partners.get(L.p) ?? 0) + 1);
        }
      }
    }
  }
  return { daily, byHour, byChannel, options, orders, partners, units };
}

/** The catalog row as the guest app sees it (admin photo and availability). */
function productOf(it: CatalogItem): Product {
  return { ...it.product, basePrice: it.price, available: it.available && !it.archived, image: it.photoUrl ?? it.product.image, imageAlt: it.product.imageAlt ?? it.product.name };
}

function Section({ title, aside, children, className }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("border-t border-hairline px-6 py-5", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-overline text-fg-2">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Relative change only: three money deltas side by side don't fit 480px with the rupee figure too. */
function relOnly(d: Delta | null): Delta | null {
  if (!d || d.noChange || d.rel == null || !Number.isFinite(d.rel)) return d;
  return { ...d, text: `${d.rel > 0 ? "+" : F.MINUS}${F.pct(Math.abs(d.rel), 1)}` };
}

function Fact({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-fg-2">{label}</dt>
      <dd className="mt-0.5 text-title-3 text-fg tnum">{value}</dd>
      {sub != null && <dd className="mt-0.5">{sub}</dd>}
    </div>
  );
}

function ItemBody({ productId, onClose }: { productId: string; onClose: () => void }) {
  const { ctx, filters, compareLabel, range } = useAdminData();
  const href = useAdminHref();
  const pIdx = ctx.catalog.findIndex((c) => c.product.id === productId);
  const item = pIdx >= 0 ? ctx.catalog[pIdx] : null;
  const units = useBreakdown("units", "item", { limit: 500, includeEmpty: true });
  const net = useBreakdown("net_sales", "item", { limit: 500, includeEmpty: true });
  const margin = useBreakdown("margin_pct", "item", { limit: 500, includeEmpty: true, noCompare: true });
  const contrib = useBreakdown("contribution", "item", { limit: 500, includeEmpty: true });
  const cls = useBreakdown("me_class", "item", { limit: 500, includeEmpty: true, noCompare: true });
  const find = (rows: typeof units) => rows.find((r) => r.key === productId) ?? null;
  const u = find(units);
  const n = find(net);
  const mg = find(margin);
  const ct = find(contrib);
  const klass = find(cls)?.value;
  const klassLabel = klass != null ? meClassLabel(klass) : null;
  const scan = useMemo(() => (pIdx >= 0 ? scanItem(ctx, filters, pIdx) : null), [ctx, filters, pIdx]);
  if (!item || !scan) return <EmptyState size="panel" title="Item not found" body="It may have been archived or removed from the menu." />;

  const p = item.product;
  const unitCost = ctx.cost.defaultCost(pIdx);
  const unitMargin = unitCost != null ? item.price - unitCost : null;
  const foodTarget = ctx.settings.targets.foodCostPct[item.product.category];
  const sparkTotal = scan.daily.reduce((a, b) => a + b.units, 0);
  const peakHour = scan.byHour.reduce((best, v, i) => (v > scan.byHour[best] ? i : best), 0);
  const hourData = scan.byHour.map((v, i) => ({ key: String(i + 10), label: F.hourLabel(i + 10), value: v }));
  const chParts = CHANNELS.map((c) => ({ key: c.id, label: c.label, value: scan.byChannel[c.id] ?? 0 })).filter((x) => x.value > 0);
  const groups = p.optionGroups
    .map((g) => {
      const rows = g.options.map((o) => ({ key: `${g.id}:${o.id}`, label: o.name, value: scan.options.get(`${g.id}:${o.id}`) ?? 0, delta: o.priceDelta }));
      const tot = g.type === "single" ? rows.reduce((a, b) => a + b.value, 0) : scan.units;
      return { g, rows, tot };
    })
    .filter((x) => x.rows.some((r) => r.value > 0));
  const partners = [...scan.partners.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([idx, c]) => ({ it: ctx.catalog[idx], share: scan.orders ? c / scan.orders : 0, count: c }));
  const unavailable = !item.available || item.archived;
  const btn = "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-label";

  return (
    <div className="pb-2">
      {/* identity */}
      <div className="flex gap-4 px-6 pt-1 pb-5">
        <ProductImage item={productOf(item)} size={88} radius="sm" dimmed={unavailable} />
        <div className="min-w-0 flex-1">
          <p className="text-caption text-fg-2">{CATEGORY_LABEL[p.category]}</p>
          <p className="mt-0.5 text-title-3 text-fg tnum">{F.inr(item.price)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {klassLabel && (
              <Badge tone={klassLabel === "Star" ? "accent" : klassLabel === "Dog" ? "outline" : "neutral"} title={CLASS_HINT[klassLabel]}>
                {klassLabel === "Star" && <Star size={16} strokeWidth={1.75} aria-hidden className="-ml-0.5" />}
                {klassLabel}
              </Badge>
            )}
            {unavailable && <Badge tone="danger">{item.archived ? "Archived" : "Unavailable"}</Badge>}
            {item.createdInAdmin && <Badge tone="info" dashed>New item</Badge>}
          </div>
          {klassLabel && <p className="mt-1.5 text-caption text-fg-2">{CLASS_HINT[klassLabel]}</p>}
        </div>
      </div>

      {/* headline */}
      <dl className="grid grid-cols-3 gap-4 border-t border-hairline px-6 py-5">
        <Fact label="Units" value={u?.value != null ? F.count(u.value) : F.DASH} sub={<DeltaText delta={relOnly(u?.delta ?? null)} size="sm" hidePeriod />} />
        <Fact label="Net sales" value={n?.value != null ? F.inrCompact(n.value) : F.DASH} sub={<DeltaText delta={relOnly(n?.delta ?? null)} size="sm" hidePeriod />} />
        <Fact label="Contribution" value={ct?.value != null ? F.inrCompact(ct.value) : F.DASH} sub={<DeltaText delta={relOnly(ct?.delta ?? null)} size="sm" hidePeriod />} />
      </dl>
      {compareLabel && <p className="-mt-3 px-6 pb-4 text-caption text-fg-3">{range.label} · changes {compareLabel}</p>}

      <Section title="Units, last 28 days" aside={<span className="text-caption text-fg-2 tnum">{F.count(sparkTotal)} units</span>}>
        <Sparkline points={scan.daily.map((d) => d.units)} height={44} area tone="series" hover format={(v) => `${F.count(v)} units`} ariaLabel={`Daily units of ${p.name}, last 28 days`} />
      </Section>

      <Section title="Units by hour of day" aside={scan.units ? <span className="text-caption text-fg-2">Peak {F.hourLabel(peakHour + 10)}</span> : undefined}>
        {scan.units ? (
          <BarChart data={hourData} orientation="v" valueFormat={(v) => F.count(v)} valueLabel="Units" height={120} ariaLabel={`Units of ${p.name} by hour the order was placed`} />
        ) : (
          <p className="text-label text-fg-3">No units sold in this range.</p>
        )}
      </Section>

      {chParts.length > 0 && (
        <Section title="By fulfilment">
          <SegmentedBar parts={chParts} dimension="channel" format={(v) => F.count(v)} variant="tall" legend ariaLabel={`Units of ${p.name} by channel`} />
        </Section>
      )}

      {groups.length > 0 && (
        <Section title="Option uptake">
          <div className="space-y-4">
            {groups.map(({ g, rows, tot }) => (
              <div key={g.id}>
                <p className="mb-1.5 text-label text-fg">{g.name}</p>
                <ul className="space-y-1.5">
                  {rows.map((r) => {
                    const share = tot ? r.value / tot : 0;
                    return (
                      <li key={r.key} className="grid grid-cols-[minmax(0,9rem)_1fr_3rem] items-center gap-3">
                        <span className="truncate text-caption text-fg-2" title={r.label}>
                          {r.label}
                          {r.delta ? <span className="text-fg-3"> {r.delta > 0 ? "+" : F.MINUS}{F.inr(Math.abs(r.delta))}</span> : null}
                        </span>
                        <span className="h-2 overflow-hidden rounded-full bg-tonal" aria-hidden>
                          <span className="block h-full rounded-full" style={{ width: `${share * 100}%`, background: "var(--viz-1)" }} />
                        </span>
                        <span className="text-right text-caption text-fg tnum">{F.pct(share, 0)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-3 text-caption text-fg-3">Share of units with each option; multi-choice groups can add past 100%.</p>
        </Section>
      )}

      <Section title="Bought with">
        {partners.length ? (
          <ol className="space-y-2.5">
            {partners.map(({ it, share }, i) => (
              <li key={it.product.id} className="flex items-center gap-3">
                <span className="w-4 text-caption text-fg-3 tnum">{i + 1}</span>
                <ProductImage item={productOf(it)} size={32} radius="xs" />
                <span className="min-w-0 flex-1 truncate text-label text-fg">{it.product.name}</span>
                <span className="text-label text-fg tnum">{F.pct(share, 0)}</span>
                <span className="w-20 text-caption text-fg-2">of its orders</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-label text-fg-3">Usually bought alone in this range.</p>
        )}
      </Section>

      <Section title="Margin" aside={<span className="text-caption text-fg-2">Default build, current price</span>}>
        {unitCost != null ? (
          <>
            <dl className="grid grid-cols-3 gap-4">
              <Fact label="Price" value={F.inr(item.price)} />
              <Fact label="Food cost" value={F.inr(unitCost)} sub={<span className={cn("text-caption", unitCost / item.price > foodTarget ? "text-danger" : "text-fg-2")}>{F.pct(unitCost / item.price, 0)} of price · target {F.pct(foodTarget, 0)}</span>} />
              <Fact label="Unit margin" value={unitMargin != null ? F.inr(unitMargin) : F.DASH} sub={mg?.value != null ? <span className="text-caption text-fg-2">{F.pct(mg.value, 0)} realised in range</span> : undefined} />
            </dl>
            <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-tonal" role="img" aria-label={`Food cost ${F.pct(unitCost / item.price, 0)} of price`}>
              <span style={{ width: `${Math.min(1, unitCost / item.price) * 100}%`, background: "var(--viz-2)" }} />
              <span className="flex-1" style={{ background: "var(--viz-1)" }} />
            </div>
            <div className="mt-1.5 flex justify-between text-caption text-fg-2">
              <span>Cost</span>
              <span>Margin</span>
            </div>
          </>
        ) : (
          <p className="text-label text-fg-3">No recipe yet, so no cost. Add one in Recipes to see margin.</p>
        )}
      </Section>

      <div className="flex flex-wrap gap-2 border-t border-hairline px-6 pt-5">
        <Link to={href("/admin/menu", { "mn.item": p.id })} onClick={onClose} className={cn(btn, "bg-primary text-on-primary hover:bg-primary-pressed")}>
          <PencilLine size={16} strokeWidth={1.75} aria-hidden />
          Edit in Menu
        </Link>
        <Link to={href(`/admin/recipes/${p.id}`)} onClick={onClose} className={cn(btn, "border border-hairline text-fg hover:bg-tonal")}>
          <CookingPot size={16} strokeWidth={1.75} aria-hidden />
          Open recipe
        </Link>
      </div>
    </div>
  );
}

export function ItemDrawer({ productId, onClose }: ItemDrawerProps) {
  const { ctx } = useAdminData();
  const item = productId ? ctx.catalog.find((c) => c.product.id === productId) : undefined;
  return (
    <Drawer open={productId != null} onClose={onClose} title={item?.product.name ?? "Item"} label="Item" subtitle={item ? item.product.caption : undefined} width={480}>
      {productId ? <ItemBody productId={productId} onClose={onClose} /> : null}
    </Drawer>
  );
}
export default ItemDrawer;
