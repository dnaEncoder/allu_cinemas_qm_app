/* Explore insight maths: point traits for colouring and brush comparison, outlier picks, the
   relationship sentence and trend co-movement. Pure functions; wording never says "causes". */
import { leastSquares, rWords, type Fit } from "../../charts/trend";
import { slotFor } from "../../charts/palette";
import { CATEGORY_LABEL, DAY_PARTS, dayPartOf, movieShort, screenName } from "../../data/entities";
import type { MetricCtx } from "../../metrics/context";
import * as F from "../../metrics/format";
import { getMetric } from "../../metrics/registry";
import type { Grain, MetricDef, ScatterPoint } from "../../metrics/types";
import { grainNoun, lcName, slopeStep, withArticle, yChange } from "./catalog";
import type { ColorBy } from "./url";

/* ---------------- traits ---------------- */

export interface Trait {
  /** Dimension id ("dayPart"). */
  dim: string;
  /** Value id ("evening"). */
  value: string;
  /** Phrase that completes "78% are …" ("evening shows"). */
  phrase: string;
}

const isWeekend = (wd: number) => wd === 0 || wd === 6;

/** What we know about a point beyond its two numbers, by grain. */
export function traitsOf(by: Grain, key: string, ctx: MetricCtx): Trait[] {
  const ds = ctx.ds;
  const noun = grainNoun(by);
  if (by === "show" || by === "interval") {
    const sh = ds.shows[Number(key)];
    if (!sh) return [];
    const we = isWeekend(ds.weekday[sh.day]);
    const dp = DAY_PARTS.find((d) => d.id === sh.dayPart)?.label ?? sh.dayPart;
    const film = sh.movieId ?? "earlier";
    return [
      { dim: "weekend", value: we ? "weekend" : "weekday", phrase: `${we ? "weekend" : "weekday"} ${noun}` },
      { dim: "dayPart", value: sh.dayPart, phrase: `${dp.toLowerCase()} ${noun}` },
      { dim: "screen", value: String(sh.screen), phrase: `on ${screenName(sh.screen)}` },
      { dim: "movie", value: film, phrase: `${movieShort(sh.movieId)} ${noun}` },
    ];
  }
  if (by === "day") {
    const wd = ds.weekday[Number(key)];
    return [
      { dim: "weekend", value: isWeekend(wd) ? "weekend" : "weekday", phrase: isWeekend(wd) ? "weekend days" : "weekdays" },
      { dim: "weekday", value: String(wd), phrase: `${F.WEEKDAY_LONG[wd]}s` },
    ];
  }
  if (by === "hour") {
    const [d, h] = key.split(":").map(Number);
    const we = isWeekend(ds.weekday[d]);
    const dp = dayPartOf(h * 60);
    const dpl = DAY_PARTS.find((x) => x.id === dp)?.label ?? dp;
    return [
      { dim: "weekend", value: we ? "weekend" : "weekday", phrase: `weekend hours`.replace("weekend", we ? "weekend" : "weekday") },
      { dim: "dayPart", value: dp, phrase: `${dpl.toLowerCase()} hours` },
    ];
  }
  if (by === "item") {
    const c = ctx.catalog.find((x) => x.product.id === key);
    if (!c) return [];
    return [{ dim: "category", value: c.product.category, phrase: `in ${CATEGORY_LABEL[c.product.category]}` }];
  }
  if (by === "hourOfDay") {
    const dp = dayPartOf(Number(key) * 60);
    return [{ dim: "dayPart", value: dp, phrase: `${(DAY_PARTS.find((x) => x.id === dp)?.label ?? dp).toLowerCase()} hours` }];
  }
  if (by === "weekday") {
    const we = isWeekend(Number(key));
    return [{ dim: "weekend", value: we ? "weekend" : "weekday", phrase: we ? "weekend days" : "weekdays" }];
  }
  return [];
}

/* ---------------- colour keys ---------------- */

export interface Coloring {
  keyOf: (key: string) => string | undefined;
  dimension?: "screen" | "movie";
  order?: string[];
  labels: Record<string, string>;
}

/** Colour key per point, folded to at most 4 values plus Other. */
export function coloringOf(c: ColorBy, by: Grain, ctx: MetricCtx, sampleKeys: string[]): Coloring | null {
  if (c === "none") return null;
  const traitFor = (dim: string) => (key: string) => traitsOf(by, key, ctx).find((t) => t.dim === dim)?.value;
  if (c === "screen") {
    const labels: Record<string, string> = {};
    for (const s of ctx.ds.screens) labels[String(s.id)] = screenName(s.id);
    return { keyOf: traitFor("screen"), dimension: "screen", labels };
  }
  if (c === "movie") {
    const labels: Record<string, string> = { other: "Other films" };
    const keyOf = (key: string) => {
      const m = traitFor("movie")(key);
      if (m == null) return undefined;
      return slotFor("movie", m) === "other" ? "other" : m;
    };
    for (const k of sampleKeys) {
      const v = keyOf(k);
      if (v && v !== "other") labels[v] = movieShort(v);
    }
    return { keyOf, dimension: "movie", labels };
  }
  if (c === "dayPart") {
    const labels = Object.fromEntries(DAY_PARTS.map((d) => [d.id, d.label]));
    return { keyOf: traitFor("dayPart"), order: DAY_PARTS.map((d) => d.id), labels };
  }
  if (c === "weekend") {
    return { keyOf: traitFor("weekend"), order: ["weekday", "weekend"], labels: { weekday: "Mon–Fri", weekend: "Sat–Sun" } };
  }
  // Category: the four with the most items keep a colour; the rest fold into grey Other.
  const counts = new Map<string, number>();
  for (const k of sampleKeys) {
    const v = traitFor("category")(k);
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
  const rest = [...counts.keys()].filter((k) => !top.includes(k));
  const catLabel = (k: string) => CATEGORY_LABEL[k as keyof typeof CATEGORY_LABEL] ?? k;
  const labels: Record<string, string> = Object.fromEntries(top.map((k) => [k, catLabel(k)]));
  labels.other = rest.length ? rest.map(catLabel).join(" & ") : "Other";
  return {
    keyOf: (key) => {
      const v = traitFor("category")(key);
      return v == null ? undefined : top.includes(v) ? v : "other";
    },
    // Exactly the named keys: anything after the fourth slot is drawn as Other.
    order: top,
    labels,
  };
}

/* ---------------- fits and outliers ---------------- */

export function fitOf(points: ScatterPoint[], log?: { x?: boolean; y?: boolean }): Fit | null {
  const tx = (v: number) => (log?.x ? Math.log10(Math.max(1e-9, v)) : v);
  const ty = (v: number) => (log?.y ? Math.log10(Math.max(1e-9, v)) : v);
  return leastSquares(points.map((p) => tx(p.x)), points.map((p) => ty(p.y)));
}

/** The 5 points furthest from the trend line (in plotted space, scaled by the y spread). */
export function outlierIds(points: ScatterPoint[], fit: Fit | null, log?: { x?: boolean; y?: boolean }, k = 5): string[] {
  if (!fit || points.length < 8) return [];
  const tx = (v: number) => (log?.x ? Math.log10(Math.max(1e-9, v)) : v);
  const ty = (v: number) => (log?.y ? Math.log10(Math.max(1e-9, v)) : v);
  return points
    .map((p) => ({ id: p.id, r: Math.abs(ty(p.y) - (fit.slope * tx(p.x) + fit.intercept)) }))
    .sort((a, b) => b.r - a.r)
    .slice(0, k)
    .map((p) => p.id);
}

export function zeroVariance(vals: number[]): boolean {
  if (vals.length < 2) return false;
  const a = vals[0];
  return vals.every((v) => Math.abs(v - a) < 1e-12);
}

/* ---------------- sentences ---------------- */

const fmtR = (r: number) => `${r < 0 ? F.MINUS : ""}${Math.abs(r).toFixed(2)}`;

/** "Weak negative relationship (r = −0.34, n = 361)." + "Each extra minute of p90 wait goes with ₹2.1 lower spend per head." */
export function relationshipSentence(opts: { xId: string; yId: string; fit: Fit | null; n: number; noun: string; xRange: number; log: boolean }): { lead: string; detail: string | null; tone: "strong" | "weak" | "none" } {
  const { xId, yId, fit, n, noun, xRange, log } = opts;
  const x = getMetric(xId);
  const y = getMetric(yId);
  if (n < 8 || !fit) return { lead: `Too few ${noun} to judge a relationship (n = ${n}).`, detail: null, tone: "none" };
  const words = rWords(fit.r);
  const rs = `r = ${fmtR(fit.r)}, n = ${n.toLocaleString("en-IN")}`;
  if (words === "no clear") {
    return {
      lead: `No clear relationship (${rs}).`,
      detail: `Knowing ${withArticle(grainNoun1(noun))}'s ${dropNoun(lower(x), grainNoun1(noun))} tells you little about its ${dropNoun(lower(y), grainNoun1(noun))}.`,
      tone: "none",
    };
  }
  const dir = fit.r < 0 ? "negative" : "positive";
  const lead = `${cap(words)} ${dir} relationship (${rs}).`;
  if (log) return { lead, detail: `On log axes; higher ${lower(x)} goes with ${fit.r < 0 ? "lower" : "higher"} ${lower(y)}.`, tone: words === "weak" ? "weak" : "strong" };
  const { step, words: stepWords } = slopeStep(x, xRange);
  const dy = fit.slope * step;
  const detail = `Each ${stepWords} goes with ${yChange(y, Math.abs(dy))} ${dy < 0 ? "lower" : "higher"} ${lower(y)}.`;
  return { lead, detail, tone: words === "weak" ? "weak" : "strong" };
}

function lower(d: MetricDef): string {
  return lcName(d.name);
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/** "interval pre-order share" after "an interval's" reads twice; drop the repeated noun. */
function dropNoun(name: string, noun: string): string {
  return name.toLowerCase().startsWith(`${noun} `) ? name.slice(noun.length + 1) : name;
}
function grainNoun1(plural: string): string {
  if (plural.endsWith("ies")) return plural.slice(0, -3) + "y";
  if (plural.endsWith("s")) return plural.slice(0, -1);
  return plural;
}

export interface SelectionSummary {
  count: number;
  sentence: string;
}

/** "Selected 23 shows: spend per head ₹121 vs ₹101 for the rest; 78% are weekend shows (vs 31%)." */
export function selectionSummary(opts: { points: ScatterPoint[]; selected: Set<string>; by: Grain; ctx: MetricCtx; xId: string; yId: string }): SelectionSummary | null {
  const { points, selected, by, ctx, xId, yId } = opts;
  const sel = points.filter((p) => selected.has(p.id));
  const rest = points.filter((p) => !selected.has(p.id));
  if (!sel.length) return null;
  const y = getMetric(yId);
  const x = getMetric(xId);
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  const noun = grainNoun(by, sel.length);
  const parts: string[] = [];
  if (rest.length) {
    parts.push(`${lower(y)} ${y.format(mean(sel.map((p) => p.y)))} vs ${y.format(mean(rest.map((p) => p.y)))} for the rest, ${lower(x)} ${x.format(mean(sel.map((p) => p.x)))} vs ${x.format(mean(rest.map((p) => p.x)))}`);
  } else {
    parts.push(`every point is selected`);
  }
  // Dimension shares: selected vs rest, top 2 positive differences.
  if (rest.length) {
    const tally = (pts: ScatterPoint[]) => {
      const m = new Map<string, { n: number; phrase: string }>();
      for (const p of pts)
        for (const t of traitsOf(by, p.id, ctx)) {
          const k = `${t.dim}:${t.value}`;
          const cur = m.get(k);
          if (cur) cur.n++;
          else m.set(k, { n: 1, phrase: t.phrase });
        }
      return m;
    };
    const a = tally(sel);
    const b = tally(rest);
    const diffs = [...a.entries()]
      .map(([k, v]) => ({ k, phrase: v.phrase, sa: v.n / sel.length, sb: (b.get(k)?.n ?? 0) / rest.length }))
      .filter((d) => d.sa - d.sb >= 0.1 && d.sa >= 0.3)
      .sort((p, q) => q.sa - q.sb - (p.sa - p.sb));
    const seenDim = new Set<string>();
    const top = diffs.filter((d) => {
      const dim = d.k.split(":")[0];
      if (seenDim.has(dim)) return false;
      seenDim.add(dim);
      return true;
    }).slice(0, 2);
    if (top.length) parts.push(top.map((d) => `${F.pct(d.sa, 0)} ${sel.length === 1 ? "is" : "are"} ${d.phrase} (vs ${F.pct(d.sb, 0)})`).join("; "));
    else if (traitsOf(by, sel[0].id, ctx).length) parts.push("no day-part, day or screen stands out");
  }
  return { count: sel.length, sentence: `Selected ${sel.length.toLocaleString("en-IN")} ${noun}: ${parts.join("; ")}.` };
}

/** Pearson r between two aligned series (skipping gaps). */
export function seriesR(a: (number | null)[], b: (number | null)[]): { r: number; n: number } | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i];
    const y = b[i];
    if (x == null || y == null) continue;
    xs.push(x);
    ys.push(y);
  }
  const fit = leastSquares(xs, ys);
  return fit ? { r: fit.r, n: fit.n } : null;
}

/** "Net sales and orders move together closely (r = 0.97 across 28 days)." */
export function coMovement(a: string, b: string, r: number, n: number, noun: string): string {
  const w = rWords(r);
  const how =
    w === "no clear" ? "don't move together" : r < 0 ? `move in opposite directions${w === "strong" ? "" : `, ${w}ly`}` : w === "strong" ? "move together closely" : w === "moderate" ? "tend to move together" : "move together only loosely";
  return `${a} and ${lcName(b)} ${how} (r = ${fmtR(r)} across ${n.toLocaleString("en-IN")} ${noun})`;
}
