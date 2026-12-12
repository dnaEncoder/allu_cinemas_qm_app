/* What-if pricing maths (plan §4.11 tab 3). Pure, so the page, the tests and the report use one formula.

   For each scenario item over the selected range, with units U, net sales N and COGS C:
     U' = U × (P' ÷ P)^e                       demand response (e ≤ 0, an assumption the user sets)
     net per unit' = N ÷ U + (P' − P)            a base-price change lands on every unit, options unchanged
     cost per unit' = C ÷ U × (1 + k)            k = ingredient cost change
     N' = U' × net per unit',  C' = U' × cost per unit',  contribution' = N' − C'
   Spillover (optional): 30% of the units an item loses (or gains) move from (or to) its category
   peers at their average net and contribution per unit. Totals are the whole menu in the slice. */
import type { ItemRow } from "../menu/common";

export const SPILL_SHARE = 0.3;
export const ELASTICITY_PRESETS = [
  { value: -0.3, label: "Low" },
  { value: -0.6, label: "Typical" },
  { value: -1.2, label: "High" },
] as const;

export interface Figures {
  units: number;
  net: number;
  cogs: number;
  contribution: number;
}

export interface ItemProjection {
  id: string;
  name: string;
  priceFrom: number;
  priceTo: number;
  base: Figures;
  scen: Figures;
  /** Default-configuration food cost % (registry basis: cost ÷ price). */
  fcPctFrom: number | null;
  fcPctTo: number | null;
  /** Contribution per unit before / after. */
  marginFrom: number;
  marginTo: number;
  /** "Pays off unless units fall more than x" (price up) or "needs units to grow x" (price down). */
  breakEven: { kind: "fall" | "grow"; share: number } | { kind: "loss" } | { kind: "none" } | null;
  noHistory: boolean;
}

export interface ScenarioInput {
  items: { id: string; price: number }[];
  /** Ingredient cost change as a fraction (0.08 = +8%). */
  costChange: number;
  elasticity: number;
  spillover: boolean;
}

export interface ScenarioResult {
  items: ItemProjection[];
  base: Figures;
  scen: Figures;
  spill: Figures;
  /** Item-only food cost % (default config, unit-weighted) before and after. */
  fcPctFrom: number | null;
  fcPctTo: number | null;
}

const fig = (units = 0, net = 0, cogs = 0): Figures => ({ units, net, cogs, contribution: net - cogs });
const add = (a: Figures, b: Figures): Figures => fig(a.units + b.units, a.net + b.net, a.cogs + b.cogs);
const sub = (a: Figures, b: Figures): Figures => fig(a.units - b.units, a.net - b.net, a.cogs - b.cogs);

export function projectItem(row: ItemRow, priceTo: number, costChange: number, elasticity: number): ItemProjection {
  const P = row.price;
  const U = row.units;
  const base = fig(U, row.net, row.cogs);
  const fcFrom = row.cost != null && P > 0 ? row.cost / P : null;
  const fcTo = row.cost != null && priceTo > 0 ? (row.cost * (1 + costChange)) / priceTo : null;
  if (U <= 0 || P <= 0) {
    return { id: row.id, name: row.name, priceFrom: P, priceTo, base, scen: base, fcPctFrom: fcFrom, fcPctTo: fcTo, marginFrom: 0, marginTo: 0, breakEven: null, noHistory: true };
  }
  const ratio = priceTo / P;
  const U2 = U * Math.pow(ratio, elasticity);
  const netPU = row.net / U;
  const netPU2 = netPU + (priceTo - P);
  const cogsPU = row.cogs / U;
  const cogsPU2 = cogsPU * (1 + costChange);
  const scen = fig(U2, U2 * netPU2, U2 * cogsPU2);
  const m0 = netPU - cogsPU;
  const m1 = netPU2 - cogsPU2;
  let breakEven: ItemProjection["breakEven"];
  if (m1 <= 0) breakEven = { kind: "loss" };
  else if (Math.abs(m1 - m0) < 1e-9) breakEven = { kind: "none" };
  else if (m1 > m0) breakEven = { kind: "fall", share: 1 - m0 / m1 };
  else breakEven = { kind: "grow", share: m0 / m1 - 1 };
  return { id: row.id, name: row.name, priceFrom: P, priceTo, base, scen, fcPctFrom: fcFrom, fcPctTo: fcTo, marginFrom: m0, marginTo: m1, breakEven, noHistory: false };
}

export function projectScenario(rows: ItemRow[], sc: ScenarioInput): ScenarioResult {
  const live = rows.filter((r) => !r.archived);
  const total = live.reduce((s, r) => add(s, fig(r.units, r.net, r.cogs)), fig());
  const byId = new Map(live.map((r) => [r.id, r]));
  const chosen = new Set(sc.items.map((i) => i.id));
  const items = sc.items.map((i) => byId.get(i.id)).filter((r): r is ItemRow => !!r).map((r) => projectItem(r, sc.items.find((x) => x.id === r.id)!.price, sc.costChange, sc.elasticity));
  let spill = fig();
  if (sc.spillover) {
    for (const p of items) {
      if (p.noHistory) continue;
      const row = byId.get(p.id)!;
      const peers = live.filter((r) => r.category === row.category && !chosen.has(r.id) && r.units > 0);
      const pu = peers.reduce((s, r) => s + r.units, 0);
      if (!pu) continue;
      const moved = SPILL_SHARE * (p.base.units - p.scen.units);
      const net = peers.reduce((s, r) => s + r.net, 0) / pu;
      const cogs = peers.reduce((s, r) => s + r.cogs, 0) / pu;
      spill = add(spill, fig(moved, moved * net, moved * cogs));
    }
  }
  const itemsBase = items.reduce((s, p) => add(s, p.base), fig());
  const itemsScen = items.reduce((s, p) => add(s, p.scen), fig());
  const scen = add(add(sub(total, itemsBase), itemsScen), spill);
  // Unit-weighted default-config food cost % across the scenario items.
  let w0 = 0;
  let w1 = 0;
  let a0 = 0;
  let a1 = 0;
  for (const p of items) {
    if (p.fcPctFrom == null || p.fcPctTo == null) continue;
    const wa = Math.max(p.base.units, 1);
    const wb = Math.max(p.scen.units, 1);
    a0 += p.fcPctFrom * wa;
    w0 += wa;
    a1 += p.fcPctTo * wb;
    w1 += wb;
  }
  return { items, base: total, scen, spill, fcPctFrom: w0 ? a0 / w0 : null, fcPctTo: w1 ? a1 / w1 : null };
}

/** Contribution change of the whole scenario at another elasticity (the sensitivity strip). */
export function contributionDeltaAt(rows: ItemRow[], sc: ScenarioInput, elasticity: number): number {
  const r = projectScenario(rows, { ...sc, elasticity });
  return r.scen.contribution - r.base.contribution;
}

/** URL encoding: "caramel-popcorn:250,coke:90". */
export function encodeItems(items: { id: string; price: number }[]): string {
  return items.map((i) => `${i.id}:${i.price}`).join(",");
}
export function decodeItems(s: string): { id: string; price: number }[] {
  return s
    .split(",")
    .map((x) => x.split(":"))
    .filter((p) => p[0] && p[1] != null && Number.isFinite(Number(p[1])))
    .map(([id, price]) => ({ id, price: Number(price) }));
}
