/* URL filter state (plan §2.3, §2.4). Every view is shareable: the global params r c s m ch g now seed
   live in the query string with defaults omitted, are carried across pages by useGlobalSearch(), and
   are mirrored to sessionStorage so /admin with no params restores the last view. */
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { ChannelId } from "../data/types";
import { SCREENS, filmDefs } from "../data/entities";
import * as F from "../metrics/format";
import type { CompareMode, TimeGrain } from "../metrics/types";

export const GLOBAL_KEYS = ["r", "c", "s", "m", "ch", "g", "now", "seed"] as const;
export const FILTERS_STORAGE_KEY = "cf-admin-filters";

export type RangePreset = "today" | "yesterday" | "7d" | "28d" | "90d" | "mtd";
export type GrainPref = "auto" | TimeGrain;

export const RANGE_PRESETS: { id: RangePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 days" },
  { id: "28d", label: "Last 28 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "mtd", label: "This month" },
];
export const COMPARE_OPTIONS: { id: CompareMode; label: string }[] = [
  { id: "prev", label: "Previous period" },
  { id: "4w", label: "Same days 4 weeks earlier" },
  { id: "none", label: "No comparison" },
];
export const GRAIN_OPTIONS: { id: GrainPref; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "hour", label: "Hour" },
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
];
export const CHANNEL_IDS: ChannelId[] = ["app-seat", "app-pickup", "walkup"];

export interface GlobalParams {
  /** Preset id or "YYYYMMDD-YYYYMMDD". */
  r: string;
  c: CompareMode;
  s: number[];
  /** Movie ids; null = "Earlier titles" (URL token `earlier`). */
  m: (string | null)[];
  ch: ChannelId[];
  g: GrainPref;
  now: string | null;
  seed: number;
}

export const DEFAULT_PARAMS: GlobalParams = { r: "28d", c: "prev", s: [], m: [], ch: [], g: "auto", now: null, seed: 1 };

const list = (v: string | null) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);

export function parseGlobal(sp: URLSearchParams): GlobalParams {
  const r = sp.get("r") ?? DEFAULT_PARAMS.r;
  const c = (["prev", "4w", "none"] as const).find((x) => x === sp.get("c")) ?? DEFAULT_PARAMS.c;
  const s = list(sp.get("s"))
    .map(Number)
    .filter((n) => SCREENS.some((x) => x.id === n));
  const m = list(sp.get("m")).map((x) => (x === "earlier" ? null : x));
  const ch = list(sp.get("ch")).filter((x): x is ChannelId => (CHANNEL_IDS as string[]).includes(x));
  const g = (["auto", "hour", "day", "week"] as const).find((x) => x === sp.get("g")) ?? DEFAULT_PARAMS.g;
  const seedN = Number(sp.get("seed"));
  return {
    r: isValidRange(r) ? r : DEFAULT_PARAMS.r,
    c,
    s: [...new Set(s)].sort(),
    m: [...new Set(m)],
    ch: [...new Set(ch)],
    g,
    now: sp.get("now"),
    seed: Number.isInteger(seedN) && seedN > 0 ? seedN : DEFAULT_PARAMS.seed,
  };
}

function isValidRange(r: string): boolean {
  return RANGE_PRESETS.some((p) => p.id === r) || /^\d{8}-\d{8}$/.test(r);
}

/** Write params into a URLSearchParams, omitting defaults; page-local keys are kept. */
export function writeGlobal(sp: URLSearchParams, p: GlobalParams): URLSearchParams {
  const out = new URLSearchParams(sp);
  const put = (k: string, v: string | null) => (v == null || v === "" ? out.delete(k) : out.set(k, v));
  put("r", p.r === DEFAULT_PARAMS.r ? null : p.r);
  put("c", p.c === DEFAULT_PARAMS.c ? null : p.c);
  put("s", p.s.length ? p.s.join(",") : null);
  put("m", p.m.length ? p.m.map((x) => x ?? "earlier").join(",") : null);
  put("ch", p.ch.length ? p.ch.join(",") : null);
  put("g", p.g === DEFAULT_PARAMS.g ? null : p.g);
  put("now", p.now);
  put("seed", p.seed === DEFAULT_PARAMS.seed ? null : String(p.seed));
  return out;
}

/** Only the global keys of a search string, as "?…" (or ""). */
export function globalSearchOf(sp: URLSearchParams): string {
  const out = new URLSearchParams();
  for (const k of GLOBAL_KEYS) {
    const v = sp.get(k);
    if (v != null) out.set(k, v);
  }
  const s = out.toString();
  return s ? `?${s}` : "";
}

/* ---------------- ranges ---------------- */

export interface ResolvedRange {
  from: number;
  to: number;
  label: string;
  preset: RangePreset | null;
}

const ymd = (iso: string) => iso.replaceAll("-", "");
const isoOfYmd = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

export function customRangeToken(fromIso: string, toIso: string): string {
  return `${ymd(fromIso)}-${ymd(toIso)}`;
}

/** Resolve a range param against the dataset calendar (day indices, inclusive). */
export function resolveRange(r: string, days: string[], today: number): ResolvedRange {
  const preset = RANGE_PRESETS.find((p) => p.id === r);
  if (preset) {
    switch (preset.id) {
      case "today":
        return { from: today, to: today, label: "Today", preset: "today" };
      case "yesterday":
        return { from: today - 1, to: today - 1, label: "Yesterday", preset: "yesterday" };
      case "7d":
        return { from: today - 6, to: today, label: preset.label, preset: "7d" };
      case "28d":
        return { from: today - 27, to: today, label: preset.label, preset: "28d" };
      case "90d":
        return { from: Math.max(0, today - 89), to: today, label: preset.label, preset: "90d" };
      case "mtd": {
        const t = F.isoToDate(days[today]);
        const from = Math.max(0, today - (t.getDate() - 1));
        return { from, to: today, label: preset.label, preset: "mtd" };
      }
    }
  }
  const m = /^(\d{8})-(\d{8})$/.exec(r);
  if (m) {
    const a = isoOfYmd(m[1]);
    const b = isoOfYmd(m[2]);
    const idx = (iso: string) => {
      if (iso <= days[0]) return 0;
      if (iso >= days[today]) return today;
      return days.indexOf(iso);
    };
    let from = idx(a);
    let to = idx(b);
    if (from > to) [from, to] = [to, from];
    return { from, to, label: F.dateRange(days[from], days[to]), preset: null };
  }
  return resolveRange(DEFAULT_PARAMS.r, days, today);
}

/** Auto granularity: ≤ 2 days → hour, ≤ 35 days → day, else week. */
export function resolveGrain(g: GrainPref, from: number, to: number): TimeGrain {
  if (g !== "auto") return g;
  const len = to - from + 1;
  return len <= 2 ? "hour" : len <= 35 ? "day" : "week";
}

/* ---------------- hooks ---------------- */

export function useGlobalParams(): [GlobalParams, (patch: Partial<GlobalParams>, opts?: { replace?: boolean }) => void] {
  const [sp, setSp] = useSearchParams();
  const params = useMemo(() => parseGlobal(sp), [sp]);
  const update = useCallback(
    (patch: Partial<GlobalParams>, opts?: { replace?: boolean }) => {
      setSp((prev) => writeGlobal(prev, { ...parseGlobal(prev), ...patch }), { replace: opts?.replace ?? false });
    },
    [setSp],
  );
  return [params, update];
}

/** "?r=7d&s=1" — the global keys only, for sidebar and cross-page links. */
export function useGlobalSearch(): string {
  const [sp] = useSearchParams();
  return useMemo(() => globalSearchOf(sp), [sp]);
}

/** Page-local params with a prefix ("ex.", "sl.", …). */
export function usePageParam(key: string, fallback: string): [string, (v: string | null) => void] {
  const [sp, setSp] = useSearchParams();
  const v = sp.get(key) ?? fallback;
  const set = useCallback(
    (nv: string | null) =>
      setSp(
        (prev) => {
          const out = new URLSearchParams(prev);
          if (nv == null || nv === fallback) out.delete(key);
          else out.set(key, nv);
          return out;
        },
        { replace: true },
      ),
    [key, fallback, setSp],
  );
  return [v, set];
}

/** Is anything non-default (drives chips and Reset)? `now` and `seed` are not user filters. */
export function isDefaultFilters(p: GlobalParams): boolean {
  return p.r === DEFAULT_PARAMS.r && p.c === DEFAULT_PARAMS.c && !p.s.length && !p.m.length && !p.ch.length;
}

/** Movie options for the filter (the four films plus "Earlier titles"). */
export function movieOptions(days: string[]): { id: string | null; label: string; screen: number | null }[] {
  const films = filmDefs(days);
  return [
    ...films.map((f) => ({ id: f.movieId as string | null, label: f.title, screen: f.screen as number | null })),
    { id: null, label: "Earlier titles", screen: null },
  ];
}
