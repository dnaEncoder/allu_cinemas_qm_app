/* Alerts inbox model: every alert that fires in the range (open and hidden), the page facets
   (al.sev, al.cat) and the small time formatters the rows use. Non-component exports live here so
   the page files stay fast-refresh clean. */
import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { ALERT_CATEGORIES, computeAlerts, type Alert, type AlertCategory } from "../../metrics/alerts";
import { useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { useAdminStore, type AlertState } from "../../state/store";
import { globalSearchOf, usePageParam } from "../../state/filters";
import type { Dataset } from "../../data/types";
import { DAY_MS } from "../../data/calendar";
import type { CsvCell } from "../../ui";

export type AlertSeverity = Alert["severity"];
export const SEVERITIES: AlertSeverity[] = ["critical", "serious", "warning"];

export interface HiddenAlert {
  alert: Alert;
  state: AlertState;
  kind: "snoozed" | "dismissed";
}

export interface AlertInbox {
  /** Open alerts, ranked (same list and order as the sidebar count and Overview). */
  open: Alert[];
  /** Snoozed or dismissed alerts that still fire in this range. */
  hidden: HiddenAlert[];
  /** Snoozed or dismissed keys that do not fire in this range. */
  hiddenElsewhere: number;
  /** Enabled rules / all rules. */
  rulesOn: number;
  rulesAll: number;
  now: number;
}

/** A state entry hides an alert while it is dismissed or its snooze has not run out. */
export function isHidden(s: AlertState | undefined, now: number): s is AlertState {
  return !!s && (!!s.dismissedAt || (!!s.snoozedUntil && s.snoozedUntil > now));
}

export function useAlertInbox(): AlertInbox {
  const { ctx, filters } = useAdminData();
  const state = useAdminStore((s) => s.alertsState);
  const loc = useLocation();
  // Only the global params feed the deep links, so page-local changes (al.cat) never recompute.
  const global = useMemo(() => globalSearchOf(new URLSearchParams(loc.search)), [loc.search]);
  const all = useMemo(() => computeAlerts({ ctx, filters }, new URLSearchParams(global), {}), [ctx, filters, global]);
  return useMemo(() => {
    const now = ctx.now;
    const open: Alert[] = [];
    const hidden: HiddenAlert[] = [];
    const firing = new Set<string>();
    for (const a of all) {
      firing.add(a.key);
      const s = state[a.key];
      if (isHidden(s, now)) hidden.push({ alert: a, state: s, kind: s.dismissedAt ? "dismissed" : "snoozed" });
      else open.push(a);
    }
    // Most recently hidden first.
    hidden.sort((x, y) => hiddenAt(y) - hiddenAt(x));
    const hiddenElsewhere = Object.entries(state).filter(([k, s]) => !firing.has(k) && isHidden(s, now)).length;
    const rules = Object.values(ctx.settings.alerts);
    return { open, hidden, hiddenElsewhere, rulesOn: rules.filter((r) => r.enabled).length, rulesAll: rules.length, now };
  }, [all, state, ctx.now, ctx.settings.alerts]);
}

function hiddenAt(h: HiddenAlert): number {
  return h.state.dismissedAt ?? h.state.snoozedUntil ?? 0;
}

/* ---------------- facets (page-local URL params) ---------------- */

export type SevFacet = AlertSeverity | "all";
export type CatFacet = AlertCategory | "all";

export function useSeverityFacet(): [SevFacet, (v: SevFacet) => void] {
  const [v, set] = usePageParam("al.sev", "all");
  const sev: SevFacet = (SEVERITIES as string[]).includes(v) ? (v as AlertSeverity) : "all";
  return [sev, (nv) => set(nv === "all" ? null : nv)];
}

export function useCategoryFacet(): [CatFacet, (v: CatFacet) => void] {
  const [v, set] = usePageParam("al.cat", "all");
  const cat: CatFacet = (ALERT_CATEGORIES as string[]).includes(v) ? (v as AlertCategory) : "all";
  return [cat, (nv) => set(nv === "all" ? null : nv)];
}

export function countBy<K extends string>(list: Alert[], key: (a: Alert) => K): Map<K, number> {
  const m = new Map<K, number>();
  for (const a of list) m.set(key(a), (m.get(key(a)) ?? 0) + 1);
  return m;
}

/* ---------------- time ---------------- */

/* Trading days run 02:00 to 02:00; ds.dayStart holds each day's midnight. */
const ROLLOVER_MS = 2 * 3_600_000;

/** Trading-day index of a moment (-1 before the window). */
function dayIndexOf(ds: Dataset, ms: number): number {
  const t = ms - ROLLOVER_MS;
  if (t < ds.dayStart[0]) return -1;
  let lo = 0;
  let hi = ds.dayStart.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ds.dayStart[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** "Today 4:22 PM", "Yesterday 10:00 PM", "Tomorrow 10:00 AM", "Tue 8 Dec, 10:00 PM". */
export function dayClock(ds: Dataset, ms: number): string {
  const t0 = ds.dayStart[ds.today] + ROLLOVER_MS;
  // Past days come from the calendar; days after today (a snooze running on) count forward.
  const rel = ms >= t0 ? Math.floor((ms - t0) / DAY_MS) : dayIndexOf(ds, ms) - ds.today;
  if (rel === 0) return `Today ${F.clock(ms)}`;
  if (rel === -1) return `Yesterday ${F.clock(ms)}`;
  if (rel === 1) return `Tomorrow ${F.clock(ms)}`;
  // Name the trading day, not the calendar day: a 10:45 PM show's interval ending at 12:30 AM
  // belongs to the evening it started on, as the alert's title says.
  const d = dayIndexOf(ds, ms);
  return `${ms < t0 && d >= 0 ? F.dateWithDay(ds.days[d]) : F.dateWithDay(ms - ROLLOVER_MS)}, ${F.clock(ms)}`;
}

/** "Today 8:42 PM" → "today 8:42 PM", for mid-sentence use. */
export const lowerDay = (s: string) => s.replace(/^(Today|Yesterday|Tomorrow)/, (w) => w.toLowerCase());

/** Duration in words, for "3 h 20 min ago" / "in 1 h 13 min". */
export function span(ms: number): string {
  const min = Math.abs(ms) / 60_000;
  if (min < 1) return "less than a minute";
  if (min < 60 * 24) return F.minutesLabel(min);
  const days = Math.round(min / (60 * 24));
  return `${days} day${days === 1 ? "" : "s"}`;
}

export interface When {
  /** Main label: "Today 4:22 PM". */
  label: string;
  /** Qualifier: "3 h 20 min ago", "in 1 h 13 min", "as of now". */
  rel: string;
  tone: "past" | "now" | "ahead";
}

/** When an alert happened, relative to the app clock. Rules on standing state (food cost, ROI)
 *  stamp the alert with now, so those read "Current" rather than a fake event time. */
export function whenOf(ds: Dataset, at: number, now: number): When {
  const diff = at - now;
  if (Math.abs(diff) < 60_000) return { label: "Current", rel: `as of ${F.clock(now)}`, tone: "now" };
  if (diff > 0) return { label: dayClock(ds, at), rel: `in ${span(diff)}`, tone: "ahead" };
  const d = dayIndexOf(ds, at);
  // Relative time only within a day; older ones read cleaner as a date.
  return { label: dayClock(ds, at), rel: d === ds.today || now - at < 86_400_000 ? `${span(diff)} ago` : "", tone: "past" };
}

/* ---------------- snooze ---------------- */

export interface SnoozeOption {
  key: string;
  label: string;
  until: number;
}

export function snoozeOptions(now: number): SnoozeOption[] {
  // "Tomorrow" is the next trading day: after 02:00 that is the next calendar day.
  const t = new Date(now);
  if (t.getHours() >= 2) t.setDate(t.getDate() + 1);
  t.setHours(10, 0, 0, 0);
  const week = now + 7 * DAY_MS;
  return [
    { key: "1h", label: "For 1 hour", until: now + 3_600_000 },
    { key: "3h", label: "For 3 hours", until: now + 3 * 3_600_000 },
    { key: "tomorrow", label: `Until tomorrow, ${F.clock(t.getTime())}`, until: t.getTime() },
    { key: "week", label: `For 7 days, until ${F.dateWithDay(week)}`, until: week },
  ];
}

/* ---------------- CSV ---------------- */

export function alertsCsv(list: Alert[], ds: Dataset, now: number): CsvCell[][] {
  return [
    ["Rank", "Severity", "Category", "When", "Alert", "Evidence", "Link"],
    ...list.map((a, i) => [i + 1, a.severity, a.category, whenOf(ds, a.at, now).label, a.title, a.evidence, `${window.location.origin}${a.href}`]),
  ];
}
