/* Explore view state ↔ URL (plan §2.4, §4.6). Every choice lives in the query string under `ex.*`,
   so a pasted link reproduces the view; defaults are omitted. Global filters ride alongside. */
import type { Grain, TimeGrain } from "../../metrics/types";

export type ExMode = "rel" | "trend" | "break" | "grid";
export type ColorBy = "none" | "screen" | "movie" | "dayPart" | "weekend" | "category";
export type AbMode = "none" | "period" | "weekend" | "channel";
export type ExOpt = "trend" | "logx" | "logy" | "labels" | "index" | "medians";

export interface ExState {
  mode: ExMode | null;
  /** Relationship: y · Breakdown / Grid: the metric. */
  y: string | null;
  x: string | null;
  /** Trend: 1–3 metrics. */
  ms: string[];
  /** Relationship "each point is"; Breakdown dimension; Grid rows. */
  by: Grain;
  /** Grid columns. */
  by2: Grain;
  /** Trend time grain ("auto" follows the global range). */
  tg: TimeGrain | "auto";
  c: ColorBy;
  sz: string | null;
  ab: AbMode;
  opts: ExOpt[];
  /** Custom title (blank = auto). */
  t: string | null;
}

export const DEFAULTS: Record<ExMode, Partial<ExState>> = {
  rel: { by: "show" },
  trend: { tg: "auto" },
  break: { by: "item" },
  grid: { by: "weekday", by2: "hourOfDay" },
};

export const EMPTY: ExState = { mode: null, y: null, x: null, ms: [], by: "show", by2: "hourOfDay", tg: "auto", c: "none", sz: null, ab: "none", opts: [], t: null };

const MODES: ExMode[] = ["rel", "trend", "break", "grid"];

export function parseEx(sp: URLSearchParams): ExState {
  const mode = sp.get("ex.mode") as ExMode | null;
  const m = mode && MODES.includes(mode) ? mode : null;
  const d = m ? DEFAULTS[m] : {};
  const list = (k: string) => (sp.get(k) ?? "").split(",").filter(Boolean);
  return {
    mode: m,
    y: sp.get("ex.y"),
    x: sp.get("ex.x"),
    ms: list("ex.m"),
    by: (sp.get("ex.by") as Grain) ?? d.by ?? EMPTY.by,
    by2: (sp.get("ex.by2") as Grain) ?? d.by2 ?? EMPTY.by2,
    tg: (sp.get("ex.g") as ExState["tg"]) ?? "auto",
    c: (sp.get("ex.c") as ColorBy) ?? "none",
    sz: sp.get("ex.sz"),
    ab: (sp.get("ex.ab") as AbMode) ?? "none",
    opts: list("ex.opts") as ExOpt[],
    t: sp.get("ex.t"),
  };
}

export const EX_KEYS = ["ex.mode", "ex.y", "ex.x", "ex.m", "ex.by", "ex.by2", "ex.g", "ex.c", "ex.sz", "ex.ab", "ex.opts", "ex.t"];

/** Write the state into a copy of `sp` (global keys kept, defaults omitted). */
export function writeEx(sp: URLSearchParams, s: ExState): URLSearchParams {
  const out = new URLSearchParams(sp);
  for (const k of EX_KEYS) out.delete(k);
  if (!s.mode) return out;
  const d = DEFAULTS[s.mode];
  const put = (k: string, v: string | null | undefined, def?: string | null) => {
    if (v != null && v !== "" && v !== def) out.set(k, v);
  };
  put("ex.mode", s.mode);
  if (s.mode === "rel") {
    put("ex.y", s.y);
    put("ex.x", s.x);
    put("ex.by", s.by, d.by);
    put("ex.c", s.c, "none");
    put("ex.sz", s.sz);
  } else if (s.mode === "trend") {
    put("ex.m", s.ms.join(","));
    put("ex.g", s.tg, "auto");
  } else if (s.mode === "break") {
    put("ex.y", s.y);
    put("ex.by", s.by, d.by);
    put("ex.ab", s.ab, "none");
  } else {
    put("ex.y", s.y);
    put("ex.by", s.by, d.by);
    put("ex.by2", s.by2, d.by2);
  }
  const opts = s.opts.filter((o) => (s.mode === "rel" ? o !== "index" : s.mode === "trend" ? o === "index" : false));
  put("ex.opts", [...new Set(opts)].sort().join(","));
  put("ex.t", s.t?.trim() || null);
  return out;
}

/** In-app href for a view, e.g. from another page's "Open in Explore". Pass the page's global search ("?r=7d…"). */
export function exploreHref(s: Partial<ExState> & { mode: ExMode }, globalSearch = ""): string {
  const base = new URLSearchParams(globalSearch.startsWith("?") ? globalSearch.slice(1) : globalSearch);
  const full: ExState = { ...EMPTY, ...DEFAULTS[s.mode], ...s, ms: s.ms ?? [], opts: s.opts ?? [] } as ExState;
  const q = writeEx(base, full).toString();
  return `/admin/explore${q ? `?${q}` : ""}`;
}
