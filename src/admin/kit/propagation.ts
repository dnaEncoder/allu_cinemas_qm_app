/* Propagation test (plan §8.1 step 7): three Manage edits applied through the admin store, each with
   before/after values for six metrics, and Undo restoring them. Pure functions so a script can run the
   same check outside the browser. */
import type { Dataset } from "../data/types";
import { buildCtx } from "../metrics/context";
import { clearAggCache, computeMetrics } from "../metrics/hooks";
import { useAdminStore } from "../state/store";
import type { Filters } from "../metrics/types";
import * as F from "../metrics/format";

export interface PropagationRow {
  label: string;
  before: string;
  after: string;
  changed: boolean;
}

export const PROP_EDITS = [
  {
    id: "ingredient",
    title: "Ingredient cost",
    action: "Popcorn kernels ₹0.16 → ₹0.24 per g",
    expect: "Contribution falls everywhere (margins are at today's costs)",
  },
  {
    id: "price",
    title: "Price",
    action: "Caramel Popcorn price +₹40, from now",
    expect: "Today's net sales diverge for orders placed after the edit",
  },
  {
    id: "discount",
    title: "New discount",
    action: "Create KIT20: 20% off, all app orders, from today",
    expect: "Redemptions appear in today's later orders",
  },
] as const;
export type PropEditId = (typeof PROP_EDITS)[number]["id"];

/** Apply one edit through the store. Returns the revision id (for Undo). */
export function applyEdit(id: PropEditId, today: number): number {
  const s = useAdminStore.getState();
  if (id === "ingredient") return s.setIngredientCost("kernels", 0.24);
  if (id === "price") {
    const cur = s.catalog.find((c) => c.product.id === "caramel-popcorn")!.price;
    return s.setPrice("caramel-popcorn", cur + 40);
  }
  return s.createDiscount({
    code: "KIT20",
    title: "20% off up to ₹120",
    terms: "App orders · created on the kit page",
    kind: "percent",
    value: 0.2,
    max: 120,
    listed: true,
    status: "active",
    startDay: today,
    endDay: null,
    scope: { kind: "all" },
    audience: { kind: "everyone" },
    channel: "app",
    dayParts: null,
    intervalOnly: false,
  } as Parameters<typeof s.createDiscount>[0]);
}

/** Six metrics across three slices: the 28-day range, today so far, and today's full-day intents. */
export function propagationSnapshot(ds: Dataset, now: number): { key: string; label: string; value: number | null; display: string }[] {
  clearAggCache();
  const snap = useAdminStore.getState().snapshot;
  const ctx = buildCtx(ds, snap, now);
  const endOfDay = ds.dayStart[ds.today] + 26 * 3_600_000;
  const ctxFull = buildCtx(ds, snap, endOfDay);
  const range: Filters = { from: ds.today - 27, to: ds.today, screens: [], movies: [], channels: [] };
  const today: Filters = { ...range, from: ds.today };
  const r = computeMetrics({ ctx, filters: range, compare: null, grain: "day" }, ["contribution", "contribution_pct"], { noSpark: true });
  const t = computeMetrics({ ctx, filters: today, compare: null, grain: "hour" }, ["net_sales"], { noSpark: true });
  const full = computeMetrics({ ctx: ctxFull, filters: today, compare: null, grain: "hour" }, ["net_sales"], { noSpark: true });
  const red = computeMetrics({ ctx: ctxFull, filters: { ...today, promo: "KIT20" }, compare: null, grain: "hour" }, ["redemptions", "disc_cost"], { noSpark: true });
  const rows = [
    { key: "contribution", label: "Contribution, 28 days", m: r[0] },
    { key: "contribution_pct", label: "Contribution margin, 28 days", m: r[1] },
    { key: "net_today", label: `Net sales today to ${F.clock(now)}`, m: t[0] },
    { key: "net_full", label: "Net sales today, full-day forecast", m: full[0] },
    { key: "redemptions", label: "KIT20 redemptions today (full day)", m: red[0] },
    { key: "disc_cost", label: "KIT20 discount cost today (full day)", m: red[1] },
  ];
  // Full precision, so an edit that moves a big number by a little still shows (₹26,93,412, not ₹26.9L).
  const full_ = (key: string, v: number | null, fallback: string) =>
    v == null ? fallback : key === "contribution_pct" ? F.pct(v, 2) : key === "redemptions" ? F.count(v) : F.inr(v);
  return rows.map((x) => ({ key: x.key, label: x.label, value: x.m.value, display: full_(x.key, x.m.value, x.m.display) }));
}

export function diffRows(before: ReturnType<typeof propagationSnapshot>, after: ReturnType<typeof propagationSnapshot>): PropagationRow[] {
  return before.map((b, i) => ({ label: b.label, before: b.display, after: after[i].display, changed: Math.abs((after[i].value ?? 0) - (b.value ?? 0)) > 1e-6 }));
}
