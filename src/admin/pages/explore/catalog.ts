/* Explore catalogue (plan §4.6): which metrics, grains and colourings the builder offers, the
   rules that keep them compatible, and the eight starter questions. Pure data; no React. */
import "../footfall/streamMetrics";
import { getMetric, grainLabel, hasMetric, scalarMetrics } from "../../metrics/registry";
import { METRIC_GROUPS, type Grain, type MetricDef, type MetricUnit, type TimeGrain } from "../../metrics/types";
import type { AbMode, ColorBy, ExMode, ExState } from "./url";

/* ---------------- grains offered per control ---------------- */

/** "Each point is" (Relationship). Hour is offered so the n > 1,200 coarsening has a real case. */
export const POINT_GRAINS: Grain[] = ["show", "interval", "day", "week", "hour", "hourOfDay", "weekday", "item", "category", "screen", "movie", "dayPart", "channel"];
/** Breakdown dimensions (plan §4.6 list, plus zone for the camera metrics). */
export const BREAK_DIMS: Grain[] = ["item", "category", "screen", "movie", "channel", "dayPart", "weekday", "hourOfDay", "tier", "payment", "promo", "zone"];
/** Grid rows / columns. */
export const GRID_DIMS: Grain[] = ["weekday", "hourOfDay", "dayPart", "week", "screen", "movie", "channel", "category", "item", "tier", "payment", "zone"];
export const TIME_GRAINS: TimeGrain[] = ["hour", "day", "week"];

/** Plural noun for a grain: "shows", "intervals", "hours of the day". */
export function grainNoun(g: Grain, n = 2): string {
  const one: Partial<Record<Grain, [string, string]>> = {
    show: ["show", "shows"],
    interval: ["interval", "intervals"],
    day: ["day", "days"],
    week: ["week", "weeks"],
    hour: ["hour", "hours"],
    hourOfDay: ["hour of the day", "hours of the day"],
    weekday: ["weekday", "weekdays"],
    item: ["item", "items"],
    category: ["category", "categories"],
    screen: ["screen", "screens"],
    movie: ["film", "films"],
    dayPart: ["day-part", "day-parts"],
    channel: ["channel", "channels"],
    tier: ["tier", "tiers"],
    payment: ["payment method", "payment methods"],
    promo: ["promo code", "promo codes"],
    zone: ["zone", "zones"],
  };
  const p = one[g] ?? [grainLabel(g).toLowerCase(), `${grainLabel(g).toLowerCase()}s`];
  return n === 1 ? p[0] : p[1];
}

/** Next coarser grain when a scatter would carry more than 1,200 points. */
export const COARSER: Partial<Record<Grain, Grain>> = { hour: "day", show: "day", interval: "day", day: "week" };
export const MAX_POINTS = 1200;

/* ---------------- metrics ---------------- */

export function exploreMetrics(): MetricDef[] {
  return scalarMetrics();
}

export function metricOk(id: string | null | undefined): id is string {
  return !!id && hasMetric(id) && !!getMetric(id).compute;
}

export function validAt(id: string, grains: Grain[]): boolean {
  const g = getMetric(id).grains;
  return grains.every((x) => g.includes(x));
}

/** "Spend per head" → axis-friendly name (short when the dictionary has one). */
export function metricName(id: string, short = false): string {
  const d = getMetric(id);
  return short ? d.short ?? d.name : d.name;
}

const UNIT_WORD: Record<MetricUnit, string> = {
  inr: "₹",
  pct: "%",
  count: "count",
  duration: "time",
  ratio: "ratio",
  rating: "stars",
  inr_per_min: "₹ per min",
  inr_per_hour: "₹ per hour",
  people: "people",
  hours: "hours",
  minutes: "minutes",
  days: "days",
  decimal: "number",
  label: "label",
};
export function unitWord(u: MetricUnit): string {
  return UNIT_WORD[u];
}

export function groupedMetrics(): { group: string; defs: MetricDef[] }[] {
  const all = exploreMetrics();
  return METRIC_GROUPS.map((g) => ({ group: g, defs: all.filter((d) => d.group === g) })).filter((g) => g.defs.length);
}

/**
 * The closest metric that works at every grain in `need`: same group and unit first, then same
 * group, then same unit, then anything. `avoid` keeps X and Y from collapsing onto one metric.
 */
export function nearestValid(id: string, need: Grain[], avoid: (string | null)[] = []): string | null {
  const cur = hasMetric(id) ? getMetric(id) : null;
  const pool = exploreMetrics().filter((d) => validAt(d.id, need) && !avoid.includes(d.id));
  if (!pool.length) return null;
  if (!cur) return pool[0].id;
  const rank = (d: MetricDef) => (d.group === cur.group ? 0 : 2) + (d.unit === cur.unit ? 0 : 1);
  return [...pool].sort((a, b) => rank(a) - rank(b))[0].id;
}

/* ---------------- colour by ---------------- */

export const COLOR_OPTIONS: { value: ColorBy; label: string }[] = [
  { value: "none", label: "None" },
  { value: "screen", label: "Screen" },
  { value: "movie", label: "Film" },
  { value: "dayPart", label: "Day-part" },
  { value: "weekend", label: "Weekday or weekend" },
  { value: "category", label: "Category" },
];

/** Why a colouring doesn't fit this grain, or null. Every colouring has at most 4 values plus Other. */
export function colorReason(c: ColorBy, by: Grain): string | null {
  if (c === "none") return null;
  const showish = by === "show" || by === "interval";
  if (c === "screen" || c === "movie" || c === "dayPart") {
    if (showish) return null;
    if (c === "dayPart" && by === "hour") return null;
    return `Each point is a ${grainNoun(by, 1)}, which mixes ${c === "screen" ? "screens" : c === "movie" ? "films" : "day-parts"}`;
  }
  if (c === "weekend") return showish || by === "day" || by === "hour" ? null : `A ${grainNoun(by, 1)} isn't on a single day`;
  if (c === "category") return by === "item" ? null : "Only items have a category";
  return null;
}

/* ---------------- A vs B (Breakdown) ---------------- */

export const AB_OPTIONS: { value: AbMode; label: string; detail: string }[] = [
  { value: "none", label: "No comparison", detail: "Ranked bars" },
  { value: "period", label: "This period vs comparison", detail: "Uses the comparison in the filter bar" },
  { value: "weekend", label: "Weekdays vs weekends", detail: "Per day, Mon–Fri against Sat–Sun" },
  { value: "channel", label: "App vs walk-up", detail: "App orders against the counter" },
];

export function abReason(ab: AbMode, metric: string | null, by: Grain, hasCompare: boolean): string | null {
  if (ab === "none") return null;
  if (ab === "period" && !hasCompare) return "Pick a comparison period in the filter bar first";
  if (ab === "weekend" && (by === "weekday" || by === "week")) return `Splitting by ${grainNoun(by, 1)} already separates weekends`;
  if (ab === "channel") {
    if (by === "channel") return "Already split by channel";
    if (metric && hasMetric(metric)) {
      const d = getMetric(metric);
      if (d.appOnly) return `${d.name} only exists for app orders`;
      if (d.venueWide) return `${d.name} comes from cameras and has no channel`;
      if (!d.grains.includes("channel")) return `${d.name} can't split by channel`;
    }
  }
  return null;
}

/* ---------------- state rules ---------------- */

/** Grains each chosen metric must support in this state. */
export function needOf(s: ExState): Grain[] {
  if (s.mode === "grid") return s.by === s.by2 ? [s.by] : [s.by, s.by2];
  return [s.by];
}

export interface Change {
  /** "Y", "X", "Metric 2", "Size", "Colour". */
  role: string;
  /** Replacement name, or null when the setting was cleared. */
  to: string | null;
  /** Plain reason ending in a full stop. */
  why: string;
}

export function changeSentence(c: Change): string {
  if (c.role === "Size" || c.role === "Colour") return `${c.role} by was turned off. ${c.why}`;
  return c.to ? `${c.role} is now ${c.to}. ${c.why}` : `${c.role} was cleared. ${c.why}`;
}

export interface Normalised {
  state: ExState;
  changes: Change[];
}

/**
 * Make a state internally consistent: drop unknown ids, swap any metric that the grain rules out
 * for its nearest valid neighbour, and clear colourings that no longer fit. Returns what changed.
 */
export function normalise(s: ExState, trendGrain: TimeGrain): Normalised {
  const out: ExState = { ...s, ms: [...s.ms], opts: [...s.opts] };
  const changes: Change[] = [];
  const swap = (role: string, id: string | null, need: Grain[], avoid: (string | null)[]): string | null => {
    if (!id || !metricOk(id)) return null;
    if (validAt(id, need)) return id;
    const next = nearestValid(id, need, avoid);
    changes.push({ role, to: next ? metricName(next) : null, why: reasonAt(id, need) });
    return next;
  };
  if (!out.mode) return { state: out, changes };
  if (out.mode === "trend") {
    const g: Grain = out.tg === "auto" ? trendGrain : out.tg;
    const ms: string[] = [];
    out.ms.slice(0, 3).forEach((id, i) => {
      const v = swap(out.ms.length > 1 ? `Metric ${i + 1}` : "The metric", id, [g], ms);
      if (v && !ms.includes(v)) ms.push(v);
    });
    out.ms = ms;
  } else {
    const need = needOf(out);
    out.y = swap(out.mode === "rel" ? "Y" : "The metric", out.y, need, [out.x]);
    if (out.mode === "rel") {
      out.x = swap("X", out.x, need, [out.y]);
      if (out.sz && (!metricOk(out.sz) || !validAt(out.sz, need))) {
        changes.push({ role: "Size", to: null, why: metricOk(out.sz) ? reasonAt(out.sz, need) : "" });
        out.sz = null;
      }
      const cr = colorReason(out.c, out.by);
      if (cr) {
        changes.push({ role: "Colour", to: null, why: `${cr}.` });
        out.c = "none";
      }
    }
  }
  return { state: out, changes };
}

function reasonAt(id: string, need: Grain[]): string {
  const d = getMetric(id);
  const g = need.find((x) => !d.grains.includes(x));
  if (!g) return "";
  if (d.grainNote) return d.grainNote.endsWith(".") ? d.grainNote : `${d.grainNote}.`;
  return `${d.name} isn't measured per ${grainNoun(g, 1)}.`;
}

/** Disabled-option reason for a metric at these grains (registry wording first). */
export function metricReason(id: string, need: Grain[]): string | null {
  return validAt(id, need) ? null : reasonAt(id, need);
}

/** What a grain change would do to the chosen metrics, for the option's detail line ("Swaps Y to Units"). */
export function grainEffect(s: ExState, patch: Partial<ExState>, trendGrain: TimeGrain): string | null {
  const n = normalise({ ...s, ...patch }, trendGrain);
  if (!n.changes.length) return null;
  const parts = n.changes.map((c) => {
    if (c.role === "Size" || c.role === "Colour") return `turns off ${c.role.toLowerCase()} by`;
    const role = c.role === "The metric" ? "the metric" : c.role;
    return c.to ? `${role} to ${c.to}` : `clears ${role}`;
  });
  const swaps = parts.filter((p) => !p.startsWith("turns") && !p.startsWith("clears"));
  const other = parts.filter((p) => p.startsWith("turns") || p.startsWith("clears"));
  const out = [swaps.length ? `Swaps ${swaps.join(", ")}` : "", ...other].filter(Boolean).join("; ");
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** "a show", "an item", "an hour". */
export function withArticle(noun: string): string {
  return `${/^(a|e|i|o|u|hour)/i.test(noun) ? "an" : "a"} ${noun}`;
}

/* ---------------- titles ---------------- */

export function autoTitle(s: ExState, effBy?: Grain): string {
  const by = effBy ?? s.by;
  switch (s.mode) {
    case "rel":
      return s.y && s.x ? `${metricName(s.y, true)} vs ${metricName(s.x, true)}, by ${grainNoun(by, 1)}` : "Relationship";
    case "trend": {
      if (!s.ms.length) return "Trend";
      const names = s.ms.map((m) => metricName(m, true));
      const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
      return `${list} over time`;
    }
    case "break": {
      if (!s.y) return "Breakdown";
      const ab = s.ab === "weekend" ? ", weekdays vs weekends" : s.ab === "channel" ? ", app vs walk-up" : s.ab === "period" ? ", against the comparison" : "";
      return `${metricName(s.y, true)} by ${grainNoun(s.by, 1)}${ab}`;
    }
    case "grid":
      return s.y ? `${metricName(s.y, true)} by ${grainNoun(s.by, 1)} and ${grainNoun(s.by2, 1)}` : "Grid";
    default:
      return "Explore & Compare";
  }
}

/* ---------------- starter questions ---------------- */

export interface Starter {
  id: string;
  question: string;
  /** What it plots, in words. */
  plots: string;
  state: Partial<ExState> & { mode: ExMode };
}

export const STARTERS: Starter[] = [
  {
    id: "preorder-queue",
    question: "Does pre-ordering shrink the queue?",
    plots: "Peak queue per 100 admits against pre-order share, one dot per interval",
    state: { mode: "rel", y: "queue_peak_per_100", x: "preorder_share", by: "interval", opts: ["trend"] },
  },
  {
    id: "wait-rating",
    question: "Does waiting hurt ratings?",
    plots: "App rating against slowest-tenth fulfilment time, one dot per interval",
    state: { mode: "rel", y: "rating", x: "fulfil_time_p90", by: "interval", opts: ["trend"] },
  },
  {
    id: "films-eat",
    question: "Which films eat?",
    plots: "Spend per head against occupancy, one dot per show, coloured by film",
    state: { mode: "rel", y: "sph", x: "occupancy", by: "show", c: "movie", opts: ["trend"] },
  },
  {
    id: "capacity-knee",
    question: "Where is our capacity knee?",
    plots: "Orders served inside the interval against orders per counter staff, per interval",
    state: { mode: "rel", y: "served_in_interval", x: "staff_load", by: "interval", opts: ["medians", "labels"] },
  },
  {
    id: "kitchen-time",
    question: "Which items earn their kitchen time?",
    plots: "Contribution per kitchen minute against units sold, per item, coloured by category",
    state: { mode: "rel", y: "interval_fit", x: "units", by: "item", c: "category", opts: ["medians", "labels"] },
  },
  {
    id: "dwell-spend",
    question: "Do longer lobby stays spend more?",
    plots: "Spend per head against pre-show lobby dwell, per show, sized by admits",
    state: { mode: "rel", y: "sph", x: "lobby_dwell_pre", by: "show", sz: "admits", opts: ["trend"] },
  },
  {
    id: "when-sell",
    question: "When do we sell?",
    plots: "Net sales by weekday and hour of the day",
    state: { mode: "grid", y: "net_sales", by: "weekday", by2: "hourOfDay" },
  },
  {
    id: "weekday-weekend",
    question: "Weekday vs weekend, by item",
    plots: "Units a day for each item, weekdays against weekends",
    state: { mode: "break", y: "units", by: "item", ab: "weekend" },
  },
];

/** Starter matching the current state (for highlighting), if any. */
export function starterOf(s: ExState): string | null {
  for (const st of STARTERS) {
    const x = st.state;
    if (x.mode !== s.mode) continue;
    if (x.y && x.y !== s.y) continue;
    if (x.x && x.x !== s.x) continue;
    if (x.by && x.by !== s.by) continue;
    if (x.by2 && x.by2 !== s.by2) continue;
    if ((x.ab ?? "none") !== s.ab && s.mode === "break") continue;
    return st.id;
  }
  return null;
}

/* ---------------- slope wording ---------------- */

/** Lower-case a metric name for mid-sentence use, keeping acronyms ("SPH", "AOV"). */
export function lcName(s: string): string {
  return /^[A-Z0-9]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

function niceStep(raw: number): number {
  if (!(raw > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** The x step to talk about ("minute", "10 points of pre-order share") and its size in x units. */
export function slopeStep(x: MetricDef, range: number): { step: number; words: string } {
  const lower = lcName(x.name);
  switch (x.unit) {
    case "duration":
      return range >= 120_000 ? { step: 60_000, words: `extra minute of ${lower}` } : { step: 10_000, words: `extra 10 seconds of ${lower}` };
    case "pct":
      return range >= 0.2 ? { step: 0.1, words: `10 points more ${lower}` } : { step: 0.01, words: `point more ${lower}` };
    default: {
      const step = niceStep(range / 5);
      return { step, words: `${x.format(step)} more ${lower}` };
    }
  }
}

/** Format a change in y ("₹2.1", "1.2pp", "0:14"). */
export function yChange(y: MetricDef, v: number): string {
  if (y.unit === "pct") return F_pp(v);
  return y.format(v);
}
function F_pp(v: number): string {
  const x = Math.abs(v * 100);
  return `${x < 10 ? x.toFixed(1) : Math.round(x)}pp`;
}

/** Re-export for the builder's grain labels. */
export { grainLabel };
