/* Chart colour: entity → slot, never index → slot (plan §5.6). Values are CSS variables
   from index.css; no hex lives here. */
export type Slot = 1 | 2 | 3 | 4 | "other";
export type Dimension = "screen" | "movie" | "channel" | "payment";

export const SLOT_COLOR: Record<Slot, string> = {
  1: "var(--viz-1)",
  2: "var(--viz-2)",
  3: "var(--viz-3)",
  4: "var(--viz-4)",
  other: "var(--viz-other)",
};

const MAP: Record<Dimension, Record<string, Slot>> = {
  screen: { "1": 1, "2": 2, "3": 3, "4": 4 },
  movie: { "kalki-2898-ad": 1, "devara-part-1": 2, "inside-out-2": 3, "the-garfield-movie": 4 },
  channel: { "app-seat": 1, walkup: 2, "app-pickup": 3 },
  payment: { upi: 1, wallet: 2, card: 3, counter: 4 },
};

/** Fixed slot for an entity. Unknown entities (Earlier titles, Other, null) fold to "other". */
export function slotFor(dimension: Dimension, entityId: string | number | null | undefined): Slot {
  if (entityId == null) return "other";
  return MAP[dimension][String(entityId)] ?? "other";
}
export function colorFor(dimension: Dimension, entityId: string | number | null | undefined): string {
  return SLOT_COLOR[slotFor(dimension, entityId)];
}
export function slotColor(slot: Slot | number): string {
  return SLOT_COLOR[(slot === 1 || slot === 2 || slot === 3 || slot === 4 ? slot : "other") as Slot];
}

export const GHOST = "var(--viz-ghost)";
export const GRID = "var(--viz-grid)";
export const AXIS = "var(--viz-axis)";
export const SURFACE = "var(--viz-surface)";
export const MARK = "var(--mark)";

/** Status hues (never series colours). */
export const STATUS_COLOR = { good: "var(--success)", warning: "var(--warning)", danger: "var(--danger)" } as const;

/* ---------- Ordinal (ordered categories: funnel stages, tiers, stage times) ---------- */
const ORD = ["var(--viz-ord-1)", "var(--viz-ord-2)", "var(--viz-ord-3)", "var(--viz-ord-4)", "var(--viz-ord-5)"];
/** Ordered steps spread across the ramp (light → dark in Lobby, dark → light in Auditorium).
    n ≤ 5 picks ramp stops; n > 5 returns the nearest stop per position (for ink choice). */
export function ordinalSteps(n: number): number[] {
  if (n > 5) return Array.from({ length: n }, (_, i) => Math.round((i / (n - 1)) * 4));
  const k = Math.max(1, n);
  if (k === 1) return [2];
  return k === 2 ? [1, 3] : k === 3 ? [0, 2, 4] : k === 4 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4];
}
/** Colours for n ordered steps; beyond 5 they are oklab mixes between neighbouring ramp stops. */
export function ordinalColors(n: number): string[] {
  if (n <= 5) return ordinalSteps(n).map((i) => ORD[i]);
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * 4;
    const lo = Math.min(3, Math.floor(t));
    const f = t - lo;
    if (f < 0.01) return ORD[lo];
    if (f > 0.99) return ORD[lo + 1];
    return `color-mix(in oklab, ${ORD[lo]} ${Math.round((1 - f) * 100)}%, ${ORD[lo + 1]})`;
  });
}
/** Ink for text printed inside an ordinal step (0–4). */
export function inkForOrdinal(step: number, theme: "lobby" | "auditorium"): string {
  if (theme === "lobby") return step >= 2 ? "var(--color-ivory-50)" : "var(--color-navy-950)";
  return step <= 2 ? "var(--color-ivory-50)" : "var(--color-navy-950)";
}

/* ---------- Sequential and diverging ---------- */
export type SeqScale = "seq-a" | "seq-b";
export type HeatScale = SeqScale | "diverging";

/** 7-step sequential colour for t in [0,1]. */
export function seqStep(t: number): number {
  return Math.max(1, Math.min(7, 1 + Math.floor(Math.max(0, Math.min(0.9999, t)) * 7)));
}
export function seqColor(scale: SeqScale, t: number): string {
  return `var(--viz-${scale}-${seqStep(t)})`;
}
export function seqColors(scale: SeqScale): string[] {
  return [1, 2, 3, 4, 5, 6, 7].map((i) => `var(--viz-${scale}-${i})`);
}
/** Diverging for t in [-1,1]: navy arm (neg) ↔ neutral ↔ gold arm (pos). */
export function divergingStep(t: number): number {
  const a = Math.abs(t);
  if (a < 0.12) return 0;
  return Math.sign(t) * (a < 0.45 ? 1 : a < 0.78 ? 2 : 3);
}
export function divergingColor(t: number): string {
  const s = divergingStep(t);
  if (s === 0) return "var(--viz-div-mid)";
  return s < 0 ? `var(--viz-div-neg-${-s})` : `var(--viz-div-pos-${s})`;
}
export const DIVERGING_STOPS = [
  "var(--viz-div-neg-3)",
  "var(--viz-div-neg-2)",
  "var(--viz-div-neg-1)",
  "var(--viz-div-mid)",
  "var(--viz-div-pos-1)",
  "var(--viz-div-pos-2)",
  "var(--viz-div-pos-3)",
];

const INK_LIGHT = "var(--color-ivory-50)";
const INK_DARK = "var(--color-navy-950)";
/** Ink for text printed inside a filled cell, chosen by the step's luminance (white or navy-950). */
export function inkForSeq(scale: SeqScale, step: number, theme: "lobby" | "auditorium"): string {
  if (theme === "lobby") return step >= (scale === "seq-a" ? 4 : 6) ? INK_LIGHT : INK_DARK;
  return step >= (scale === "seq-a" ? 5 : 4) ? INK_DARK : INK_LIGHT;
}
export function inkForDiverging(step: number, theme: "lobby" | "auditorium"): string {
  const a = Math.abs(step);
  if (theme === "lobby") return a >= 3 ? INK_LIGHT : "var(--fg)";
  return a >= 3 ? INK_DARK : "var(--fg)";
}
/** Ink for a categorical slot fill (tall segmented bar, timeline spans). */
export function inkForSlot(slot: Slot, theme: "lobby" | "auditorium"): string {
  if (slot === "other") return "var(--fg)";
  // By luminance: Lobby slots 1 and 4 are dark (ivory ink), 2 and 3 are mid (navy ink);
  // Auditorium slots 1 and 2 are light (navy ink), 3 and 4 are dark (ivory ink).
  if (theme === "lobby") return slot === 1 || slot === 4 ? INK_LIGHT : INK_DARK;
  return slot === 1 || slot === 2 ? INK_DARK : INK_LIGHT;
}

/** Lighter step of the same hue for tracks (meters, bullets). */
export function trackColor(color: string, pct = 18): string {
  return `color-mix(in oklab, ${color} ${pct}%, transparent)`;
}
/** Hovered mark lightens ~8% toward the surface. */
export function hoverColor(color: string): string {
  return `color-mix(in oklab, ${color} 86%, var(--viz-surface))`;
}
/** Area fill at ~14%. */
export function areaColor(color: string, pct = 14): string {
  return `color-mix(in oklab, ${color} ${pct}%, transparent)`;
}
