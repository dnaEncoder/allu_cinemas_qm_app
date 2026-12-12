/* The live slice (plan §6.4). Today's orders are generated for the whole day as intents; reports
   reveal those placed ≤ now. Intents are priced on read with the catalog and discounts in force at
   their placedAt, so a price edit diverges today's net sales from that moment on, turning an item
   off drops or substitutes it in later intents, and a new code starts redeeming. History is untouched. */
import { TAX_RATE } from "@/data/session";
import type { CostTable } from "../metrics/costing";
import { defaultMaskFor } from "../metrics/costing";
import { uptakeFor } from "./entities";
import type { CatalogItem, Dataset, DiscountDef } from "./types";

export interface LiveSegment {
  /** App-time ms this state starts (−Infinity for the base state). */
  at: number;
  catalog: CatalogItem[];
  discounts: DiscountDef[];
  cost: Pick<CostTable, "priceOf">;
}

export interface LiveOverlay {
  orderFrom: number;
  orderTo: number;
  gross: Float64Array;
  discount: Float64Array;
  promoDisc: Float64Array;
  voucherDisc: Float64Array;
  net: Float64Array;
  tax: Float64Array;
  promo: (string | null)[];
  lineFrom: number;
  lineTo: number;
  lineProduct: Int32Array;
  lineMask: Int32Array;
  linePrice: Float64Array;
  /** 0 = dropped (unavailable, no substitute). */
  lineQty: Int32Array;
  /** Orders whose pricing differs from the generated intent. */
  changedOrders: number;
}

function hash32(n: number): number {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** Build the overlay. Returns null when no live-relevant edit exists (identity). */
export function buildLive(ds: Dataset, segments: LiveSegment[]): LiveOverlay | null {
  if (segments.length <= 1) return null;
  const orderFrom = ds.index.ordersByDayStart[ds.today];
  const orderTo = ds.index.ordersByDayStart[ds.today + 1];
  const n = orderTo - orderFrom;
  const lineFrom = n ? ds.orders[orderFrom].lineStart : ds.lines.length;
  const lineTo = n ? ds.orders[orderTo - 1].lineStart + ds.orders[orderTo - 1].lineCount : ds.lines.length;
  const L = lineTo - lineFrom;
  const ov: LiveOverlay = {
    orderFrom,
    orderTo,
    gross: new Float64Array(n),
    discount: new Float64Array(n),
    promoDisc: new Float64Array(n),
    voucherDisc: new Float64Array(n),
    net: new Float64Array(n),
    tax: new Float64Array(n),
    promo: new Array(n).fill(null),
    lineFrom,
    lineTo,
    lineProduct: new Int32Array(L),
    lineMask: new Int32Array(L),
    linePrice: new Float64Array(L),
    lineQty: new Int32Array(L),
    changedOrders: 0,
  };
  for (let i = 0; i < n; i++) {
    const o = ds.orders[orderFrom + i];
    // The state in force when the intent was placed.
    let s = 0;
    for (let k = 1; k < segments.length; k++) if (segments[k].at <= o.placedAt) s = k;
    const seg = segments[s];
    if (s === 0) {
      ov.gross[i] = o.gross;
      ov.discount[i] = o.discount;
      ov.promoDisc[i] = o.promoDiscount;
      ov.voucherDisc[i] = o.voucherDiscount;
      ov.net[i] = o.net;
      ov.tax[i] = o.tax;
      ov.promo[i] = o.promoCode;
      for (let li = o.lineStart; li < o.lineStart + o.lineCount; li++) {
        const l = ds.lines[li];
        const j = li - lineFrom;
        ov.lineProduct[j] = l.productIdx;
        ov.lineMask[j] = l.optionMask;
        ov.linePrice[j] = l.unitPricePaid;
        ov.lineQty[j] = l.quantity;
      }
      continue;
    }
    // Reprice lines.
    let gross = 0;
    const catGross = new Map<string, number>();
    const itemGross = new Map<string, number>();
    for (let li = o.lineStart; li < o.lineStart + o.lineCount; li++) {
      const l = ds.lines[li];
      const j = li - lineFrom;
      let p = l.productIdx;
      let mask = l.optionMask;
      if (!seg.catalog[p]?.available) {
        // Substitute within the category (seeded by line index), or drop.
        const cat = seg.catalog[p].product.category;
        const alts: number[] = [];
        seg.catalog.forEach((c, k) => {
          if (k !== p && c.available && !c.archived && !c.createdInAdmin && c.product.category === cat) alts.push(k);
        });
        if (alts.length) {
          p = alts[Math.floor(hash32(li) * alts.length)];
          mask = defaultMaskFor(seg.catalog[p].product);
        } else p = -1;
      }
      ov.lineProduct[j] = p < 0 ? l.productIdx : p;
      ov.lineMask[j] = mask;
      if (p < 0) {
        ov.lineQty[j] = 0;
        ov.linePrice[j] = 0;
        continue;
      }
      const price = seg.cost.priceOf(p, mask);
      ov.linePrice[j] = price;
      ov.lineQty[j] = l.quantity;
      const lg = price * l.quantity;
      gross += lg;
      const c = seg.catalog[p].product;
      catGross.set(c.category, (catGross.get(c.category) ?? 0) + lg);
      itemGross.set(c.id, (itemGross.get(c.id) ?? 0) + lg);
    }
    // Promo: the original code if still active; otherwise a code created today may redeem.
    let code: string | null = null;
    let promo = 0;
    const isApp = o.channel !== "walkup";
    const eligibleGross = (d: DiscountDef) =>
      d.scope.kind === "all" ? gross : d.scope.kind === "category" ? (catGross.get(d.scope.category) ?? 0) : d.scope.productIds.reduce((s, id) => s + (itemGross.get(id) ?? 0), 0);
    const show = ds.shows[o.showIdx];
    const eligible = (d: DiscountDef) => {
      if (!isApp || d.status !== "active") return false;
      if (d.intervalOnly && !o.scheduled) return false;
      if (d.dayParts && !d.dayParts.includes(show.dayPart)) return false;
      if (d.audience.kind === "first-order" && !o.firstAppOrder) return false;
      if (d.audience.kind === "tier") {
        const order = ["blue", "gold", "grandeur", "legacy"];
        if (!o.tier || order.indexOf(o.tier) < order.indexOf(d.audience.min)) return false;
      }
      // Nothing in scope means nothing to discount: a ₹0 "redemption" is not a redemption.
      const g = eligibleGross(d);
      return g > 0 && g >= (d.minSpend ?? 0);
    };
    if (o.promoCode) {
      const d = seg.discounts.find((x) => x.code === o.promoCode);
      if (d && eligible(d)) code = d.code;
    } else if (isApp) {
      for (const d of seg.discounts) {
        if (!d.createdInAdmin || d.createdAt == null || d.createdAt > o.placedAt) continue;
        if (eligible(d) && o.roll < uptakeFor(d)) {
          code = d.code;
          break;
        }
      }
    }
    if (code) {
      const d = seg.discounts.find((x) => x.code === code)!;
      const base = eligibleGross(d);
      promo = d.kind === "percent" ? Math.min(d.max ?? Infinity, Math.round(base * d.value)) : Math.min(base, d.value);
    }
    const voucher = Math.min(o.voucherDiscount, Math.max(0, gross - promo));
    const points = Math.min(o.pointsDiscount, Math.max(0, gross - promo - voucher));
    const discount = promo + voucher + points;
    const net = gross - discount;
    ov.gross[i] = gross;
    ov.discount[i] = discount;
    ov.promoDisc[i] = promo;
    ov.voucherDisc[i] = voucher;
    ov.net[i] = net;
    ov.tax[i] = Math.round(net * TAX_RATE * 100) / 100;
    ov.promo[i] = code;
    if (Math.abs(net - o.net) > 0.001 || code !== o.promoCode) ov.changedOrders++;
  }
  return ov;
}
