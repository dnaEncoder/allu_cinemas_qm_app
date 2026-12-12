/* Menu page model: per-item order statistics the registry doesn't cover (option uptake, hour of day,
   channel split, bought-with), new-item defaults and option-group validation. Pure functions. */
import { useMemo } from "react";
import type { OptionChoice, OptionGroup, ProductCategory, ProductIconKey } from "@/types";
import { optionBitsFor } from "../../data/entities";
import type { CatalogItem } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import { useAdminData } from "../../metrics/hooks";
import type { Filters } from "../../metrics/types";
import { forEachOrder } from "./common";

export interface ItemStats {
  /** Units of this item in the slice. */
  units: number;
  /** Orders containing it. */
  orders: number;
  /** "group:option" → units sold with that option. */
  uptake: Map<string, number>;
  /** Units by hour of day (0–23, cinema local time). */
  hours: number[];
  channels: Record<"app-seat" | "app-pickup" | "walkup", number>;
  /** Other product index → orders that also contain it. */
  withOther: Map<number, number>;
}

export function itemStats(ctx: MetricCtx, f: Filters, item: CatalogItem, productIdx: number): ItemStats {
  const bits = optionBitsFor(item.product);
  const out: ItemStats = { units: 0, orders: 0, uptake: new Map(bits.map((b) => [b.key, 0])), hours: new Array(24).fill(0), channels: { "app-seat": 0, "app-pickup": 0, walkup: 0 }, withOther: new Map() };
  const ds = ctx.ds;
  forEachOrder(ctx, f, (v) => {
    let qty = 0;
    for (const l of v.lines) {
      if (l.productIdx !== productIdx || l.qty <= 0) continue;
      qty += l.qty;
      for (const b of bits) if (l.mask & (1 << b.bit)) out.uptake.set(b.key, (out.uptake.get(b.key) ?? 0) + l.qty);
    }
    if (!qty) return;
    out.units += qty;
    out.orders += 1;
    const h = Math.floor((v.o.placedAt - ds.dayStart[v.o.day]) / 3_600_000);
    if (h >= 0 && h < 24) out.hours[h] += qty;
    out.channels[v.o.channel] += qty;
    const seen = new Set<number>();
    for (const l of v.lines) if (l.productIdx !== productIdx && l.qty > 0 && !seen.has(l.productIdx)) seen.add(l.productIdx);
    for (const p of seen) out.withOther.set(p, (out.withOther.get(p) ?? 0) + 1);
  });
  return out;
}

export function useItemStats(item: CatalogItem | null, productIdx: number): ItemStats | null {
  const { ctx, filters } = useAdminData();
  return useMemo(() => (item ? itemStats(ctx, filters, item, productIdx) : null), [ctx, filters, item, productIdx]);
}

export const ICON_BY_CATEGORY: Record<ProductCategory, ProductIconKey> = {
  combos: "group",
  popcorn: "popcorn",
  snacks: "fries",
  beverages: "cup",
  desserts: "ice-cream",
};

export const DEFAULT_PREP: Record<ProductCategory, number> = { combos: 4, popcorn: 2, snacks: 5, beverages: 1, desserts: 2 };

export const slugId = (s: string, fallback: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || fallback;

/* ---------------- option groups (new item) ---------------- */

export interface DraftChoice {
  uid: string;
  name: string;
  delta: number | null;
  isDefault: boolean;
}
export interface DraftGroup {
  uid: string;
  name: string;
  type: "single" | "multi";
  required: boolean;
  max: number | null;
  display: "tiles" | "chips" | "rows";
  choices: DraftChoice[];
}

let seq = 0;
export const uid = () => `u${++seq}`;

export const GROUP_TEMPLATES: { key: string; label: string; make: () => DraftGroup }[] = [
  {
    key: "size",
    label: "Size",
    make: () => ({
      uid: uid(),
      name: "Size",
      type: "single",
      required: true,
      max: 1,
      display: "tiles",
      choices: [
        { uid: uid(), name: "Regular", delta: 0, isDefault: true },
        { uid: uid(), name: "Large", delta: 60, isDefault: false },
      ],
    }),
  },
  {
    key: "addons",
    label: "Add-ons",
    make: () => ({ uid: uid(), name: "Add-ons", type: "multi", required: false, max: 3, display: "chips", choices: [{ uid: uid(), name: "Extra cheese", delta: 30, isDefault: false }] }),
  },
  {
    key: "blank",
    label: "Blank group",
    make: () => ({ uid: uid(), name: "", type: "single", required: false, max: 1, display: "rows", choices: [{ uid: uid(), name: "", delta: 0, isDefault: false }] }),
  },
];

export interface GroupErrors {
  name?: string;
  choices?: string;
  max?: string;
  /** choice uid → error */
  choice: Record<string, string>;
  delta: Record<string, string>;
}

export function validateGroups(groups: DraftGroup[], basePrice: number | null): Record<string, GroupErrors> {
  const out: Record<string, GroupErrors> = {};
  const names = new Map<string, number>();
  for (const g of groups) names.set(g.name.trim().toLowerCase(), (names.get(g.name.trim().toLowerCase()) ?? 0) + 1);
  for (const g of groups) {
    const e: GroupErrors = { choice: {}, delta: {} };
    const n = g.name.trim();
    if (!n) e.name = "Name the group";
    else if ((names.get(n.toLowerCase()) ?? 0) > 1) e.name = "Another group has this name";
    const minChoices = g.type === "single" ? 2 : 1;
    if (g.choices.length < minChoices) e.choices = g.type === "single" ? "A pick-one group needs at least 2 choices" : "Add at least one choice";
    const seen = new Map<string, number>();
    for (const c of g.choices) seen.set(c.name.trim().toLowerCase(), (seen.get(c.name.trim().toLowerCase()) ?? 0) + 1);
    for (const c of g.choices) {
      const cn = c.name.trim();
      if (!cn) e.choice[c.uid] = "Name the choice";
      else if ((seen.get(cn.toLowerCase()) ?? 0) > 1) e.choice[c.uid] = "Duplicate choice";
      if (c.delta == null) e.delta[c.uid] = "Enter ₹0 or more";
      else if (c.delta < -999 || c.delta > 999) e.delta[c.uid] = "Between −₹999 and ₹999";
      else if (basePrice != null && basePrice + c.delta < 1) e.delta[c.uid] = `Price would drop below ₹1`;
    }
    if (g.type === "multi") {
      if (g.max == null || g.max < 1) e.max = "At least 1";
      else if (g.max > g.choices.length && g.choices.length > 0) e.max = `At most ${g.choices.length} (the number of choices)`;
    }
    if (g.type === "single" && g.required && g.choices.length >= 2 && !g.choices.some((c) => c.isDefault)) e.choices = "Pick a default so guests can quick-add";
    if (e.name || e.choices || e.max || Object.keys(e.choice).length || Object.keys(e.delta).length) out[g.uid] = e;
  }
  return out;
}

export function toOptionGroups(groups: DraftGroup[]): OptionGroup[] {
  const usedG = new Set<string>();
  return groups.map((g) => {
    let gid = slugId(g.name, "group");
    for (let k = 2; usedG.has(gid); k++) gid = `${slugId(g.name, "group")}-${k}`;
    usedG.add(gid);
    const usedC = new Set<string>();
    const options: OptionChoice[] = g.choices.map((c) => {
      let cid = slugId(c.name, "choice");
      for (let k = 2; usedC.has(cid); k++) cid = `${slugId(c.name, "choice")}-${k}`;
      usedC.add(cid);
      return { id: cid, name: c.name.trim(), priceDelta: c.delta ?? 0, ...(c.isDefault ? { default: true } : {}) };
    });
    const max = g.type === "single" ? 1 : Math.max(1, g.max ?? 1);
    return { id: gid, name: g.name.trim(), type: g.type, required: g.required, min: g.required ? 1 : 0, max, display: g.display, options };
  });
}

export function groupRule(g: Pick<OptionGroup, "type" | "required" | "max">): string {
  if (g.type === "single") return g.required ? "Pick one · required" : "Pick one · optional";
  return `Pick up to ${g.max}${g.required ? " · at least one" : " · optional"}`;
}
