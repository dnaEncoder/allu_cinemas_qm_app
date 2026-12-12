/* The drawer's "Projected impact" (plan §4.9): replay the proposed rule over the trailing 28 full days
   of app orders, with the same eligibility the live slice applies (data/live.ts: app channel, interval
   pre-orders, day-parts, audience, scope gross ≥ minimum spend; one code per order) and the uptake of
   the most similar existing code (entities.uptakeFor). Everything here is a projection, labelled so. */
import type { ProductCategory } from "@/types";
import { uptakeFor } from "../../data/entities";
import type { DayPart, TierId } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import { forEachOrder } from "../menu/common";
import type { DiscountInput } from "./model";
import { similarCode } from "./model";

export const TRAILING_DAYS = 28;
const TIER_ORDER: TierId[] = ["blue", "gold", "grandeur", "legacy"];

/** One trailing app order, reduced to what eligibility and cost need. */
interface TrailOrder {
  gross: number;
  cogs: number;
  dayPart: DayPart;
  scheduled: boolean;
  first: boolean;
  tier: TierId | null;
  /** Already used a code (one offer per order, so it can't take a new one). */
  hasPromo: boolean;
  cat: Partial<Record<ProductCategory, number>>;
  items: Map<string, number>;
}

const cache = new WeakMap<MetricCtx, TrailOrder[]>();

/** Trailing 28 full days of app orders (today excluded), at today's menu prices and costs. */
export function trailingOrders(ctx: MetricCtx): TrailOrder[] {
  const hit = cache.get(ctx);
  if (hit) return hit;
  const ds = ctx.ds;
  const out: TrailOrder[] = [];
  const f = { from: Math.max(0, ds.today - TRAILING_DAYS), to: ds.today - 1, screens: [], movies: [], channels: ["app-seat", "app-pickup"] as ("app-seat" | "app-pickup")[] };
  forEachOrder(ctx, f, (v) => {
    const cat: TrailOrder["cat"] = {};
    const items = new Map<string, number>();
    let cogs = 0;
    for (const l of v.lines) {
      if (!l.qty) continue;
      const it = ctx.catalog[l.productIdx];
      if (!it) continue;
      const g = l.price * l.qty;
      const c = it.product.category;
      cat[c] = (cat[c] ?? 0) + g;
      items.set(it.product.id, (items.get(it.product.id) ?? 0) + g);
      cogs += (ctx.cost.costOf(l.productIdx, l.mask) ?? 0) * l.qty;
    }
    out.push({
      gross: v.gross,
      cogs,
      dayPart: ds.shows[v.o.showIdx].dayPart,
      scheduled: v.o.scheduled,
      first: v.o.firstAppOrder,
      tier: v.o.tier,
      hasPromo: v.promo != null,
      cat,
      items,
    });
  });
  cache.set(ctx, out);
  return out;
}

export interface Projection {
  /** Eligible app orders per week that had no other code. */
  eligibleWeek: number;
  /** Eligible orders per week that already used another code (they keep it). */
  takenWeek: number;
  uptake: number;
  similar: { code: string; why: string };
  redemptionsWeek: number;
  avgDiscount: number;
  costWeek: number;
  /** Extra basket per redeeming order that pays for the discount at the eligible orders' margin. */
  breakEvenLift: number | null;
  /** Contribution margin on eligible baskets before the code. */
  marginBefore: number | null;
  /** Contribution ÷ net on eligible baskets after the code. */
  marginAfter: number | null;
  /** Median eligible basket and the saving the guest sees on it. */
  typicalBasket: number | null;
  typicalSaving: number | null;
}

type Rule = Pick<DiscountInput, "code" | "kind" | "value" | "max" | "minSpend" | "scope" | "audience" | "dayParts" | "intervalOnly">;

export function discountOn(rule: Pick<Rule, "kind" | "value" | "max">, base: number): number {
  if (base <= 0) return 0;
  return rule.kind === "percent" ? Math.min(rule.max ?? Infinity, Math.round(base * rule.value)) : Math.min(base, rule.value);
}

export function project(ctx: MetricCtx, rule: Rule): Projection {
  const orders = trailingOrders(ctx);
  const weeks = TRAILING_DAYS / 7;
  const scopeGross = (o: TrailOrder) =>
    rule.scope.kind === "all" ? o.gross : rule.scope.kind === "category" ? (o.cat[rule.scope.category] ?? 0) : rule.scope.productIds.reduce((s, id) => s + (o.items.get(id) ?? 0), 0);
  let eligible = 0;
  let taken = 0;
  let disc = 0;
  let gross = 0;
  let cogs = 0;
  const baskets: { gross: number; base: number }[] = [];
  for (const o of orders) {
    if (rule.intervalOnly && !o.scheduled) continue;
    if (rule.dayParts && !rule.dayParts.includes(o.dayPart)) continue;
    if (rule.audience.kind === "first-order" && !o.first) continue;
    if (rule.audience.kind === "tier" && (!o.tier || TIER_ORDER.indexOf(o.tier) < TIER_ORDER.indexOf(rule.audience.min))) continue;
    const base = scopeGross(o);
    if (base <= 0 || base < (rule.minSpend ?? 0)) continue;
    if (o.hasPromo) {
      taken++;
      continue;
    }
    eligible++;
    disc += discountOn(rule, base);
    gross += o.gross;
    cogs += o.cogs;
    baskets.push({ gross: o.gross, base });
  }
  const uptake = uptakeFor({ code: rule.code || "__new", kind: rule.kind, value: rule.value, minSpend: rule.minSpend, intervalOnly: rule.intervalOnly, audience: rule.audience });
  const avgDiscount = eligible ? disc / eligible : 0;
  const marginBefore = gross ? (gross - cogs) / gross : null;
  const netAfter = gross - disc;
  baskets.sort((a, b) => a.gross - b.gross);
  const mid = baskets.length ? baskets[Math.floor(baskets.length / 2)] : null;
  return {
    eligibleWeek: eligible / weeks,
    takenWeek: taken / weeks,
    uptake,
    similar: similarCode({ code: rule.code || "__new", kind: rule.kind, value: rule.value, minSpend: rule.minSpend, intervalOnly: rule.intervalOnly, audience: rule.audience }),
    redemptionsWeek: (eligible / weeks) * uptake,
    avgDiscount,
    costWeek: (eligible / weeks) * uptake * avgDiscount,
    breakEvenLift: marginBefore && marginBefore > 0 && eligible ? avgDiscount / marginBefore : null,
    marginBefore,
    marginAfter: netAfter > 0 ? (netAfter - cogs) / netAfter : null,
    typicalBasket: mid?.gross ?? null,
    typicalSaving: mid ? discountOn(rule, mid.base) : null,
  };
}
