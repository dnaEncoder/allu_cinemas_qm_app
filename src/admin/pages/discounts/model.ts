/* Discounts (plan §4.9): the pure model behind the list, the detail page and the drawer. Offer wording,
   status, run windows, the form ↔ DiscountDef mapping, validation and the "most similar code" rule that
   the live slice uses for uptake (data/entities.uptakeFor). No React here. */
import type { ProductCategory } from "@/types";
import { CATEGORY_LABEL, DAY_PARTS, PROMO_UPTAKE, TIER_IDS, TIER_LABEL } from "../../data/entities";
import type { Dataset, DayPart, DiscountDef, DiscountStatus, TierId } from "../../data/types";
import * as F from "../../metrics/format";

/* ---------------- dates ---------------- */

/** ISO date of a day index; works past today (schedules end in the future). */
export function isoOfDay(ds: Dataset, idx: number): string {
  if (idx >= 0 && idx < ds.days.length) return ds.days[idx];
  const t = F.isoToDate(ds.days[ds.today]);
  return F.dateToIso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + (idx - ds.today)));
}

/** Day index of an ISO date (relative to today; may be negative or past today). */
export function dayOfIso(ds: Dataset, iso: string): number {
  const a = F.isoToDate(ds.days[ds.today]);
  const b = F.isoToDate(iso);
  return ds.today + Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);
}

export const dayShort = (ds: Dataset, idx: number) => F.dateShort(isoOfDay(ds, idx));
export const dayWithWeekday = (ds: Dataset, idx: number) => F.dateWithDay(isoOfDay(ds, idx));

/** The days a code could have redeemed in the dataset: [from, to] or null (not started yet). */
export function runWindow(d: Pick<DiscountDef, "startDay" | "endDay">, today: number): { from: number; to: number } | null {
  const from = Math.max(0, d.startDay);
  const to = Math.min(today, d.endDay ?? today);
  return from > today || to < from ? null : { from, to };
}

export function runText(ds: Dataset, d: Pick<DiscountDef, "startDay" | "endDay" | "status">): string {
  const start = d.startDay < 0 ? null : d.startDay;
  if (d.status === "scheduled") return d.endDay != null ? `${dayShort(ds, d.startDay)} – ${dayShort(ds, d.endDay)}` : `From ${dayShort(ds, d.startDay)}`;
  if (d.endDay != null) return F.dateRange(isoOfDay(ds, Math.max(0, d.startDay)), isoOfDay(ds, d.endDay));
  if (start == null || start === 0) return "Running all period";
  if (start === ds.today) return "Since today";
  return `Since ${dayShort(ds, start)}`;
}

/* ---------------- wording ---------------- */

export const rupees = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;

/** The rule in a few words: "10% off up to ₹150", "Flat ₹50, min ₹349". */
export function offerText(d: Pick<DiscountDef, "kind" | "value" | "max" | "minSpend">): string {
  const min = d.minSpend ? `, min ${rupees(d.minSpend)}` : "";
  if (d.kind === "percent") return `${Math.round(d.value * 100)}% off${d.max ? ` up to ${rupees(d.max)}` : ""}${min}`;
  return `Flat ${rupees(d.value)}${min}`;
}

export function catShort(c: ProductCategory): string {
  return CATEGORY_LABEL[c].replace("Nachos & ", "");
}

export function dayPartsText(parts: DayPart[]): string {
  const names = DAY_PARTS.filter((p) => parts.includes(p.id)).map((p) => p.label.toLowerCase());
  if (names.length <= 1) return `${names[0] ?? ""} shows`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} shows`;
}

/** Conditions beyond the rule: "Interval pre-orders · first app order · Popcorn only". */
export function conditionsText(d: Pick<DiscountDef, "scope" | "audience" | "dayParts" | "intervalOnly">, productName?: (id: string) => string): string {
  const out: string[] = [];
  if (d.scope.kind === "category") out.push(`${catShort(d.scope.category)} only`);
  if (d.scope.kind === "items") out.push(d.scope.productIds.length === 1 && productName ? `${productName(d.scope.productIds[0])} only` : `${d.scope.productIds.length} items`);
  if (d.intervalOnly) out.push("Interval pre-orders");
  if (d.dayParts?.length) out.push(dayPartsText(d.dayParts).replace(/^./, (c) => c.toUpperCase()));
  if (d.audience.kind === "first-order") out.push("First app order");
  if (d.audience.kind === "tier") out.push(`${TIER_LABEL[d.audience.min]} and above`);
  return out.length ? out.join(" · ") : "Every app order";
}

/* ---------------- status ---------------- */

export type StatusTone = "live" | "paused" | "ended" | "scheduled";

export interface StatusInfo {
  status: DiscountStatus;
  tone: StatusTone;
  /** "Active", "Paused", "Ended 3 Nov", "Starts 14 Dec". */
  word: string;
  /** "unlisted" qualifier. */
  qualifier?: string;
}

export function statusOf(ds: Dataset, d: DiscountDef): StatusInfo {
  const unlisted = d.listed ? undefined : "unlisted";
  switch (d.status) {
    case "active":
      return { status: d.status, tone: "live", word: "Active", qualifier: unlisted };
    case "paused":
      return { status: d.status, tone: "paused", word: "Paused", qualifier: unlisted };
    case "scheduled":
      return { status: d.status, tone: "scheduled", word: `Starts ${dayShort(ds, d.startDay)}`, qualifier: unlisted };
    case "ended":
      return { status: d.status, tone: "ended", word: d.endDay != null ? `Ended ${dayShort(ds, d.endDay)}` : "Ended" };
  }
}

/* ---------------- similar code (mirrors entities.uptakeFor) ---------------- */

type UptakeInput = Pick<DiscountDef, "code" | "kind" | "value" | "minSpend" | "intervalOnly" | "audience">;

/** Which seeded code the live slice borrows uptake from, and why (for the projection's wording). */
export function similarCode(d: UptakeInput): { code: string; why: string } {
  if (PROMO_UPTAKE[d.code] != null) return { code: d.code, why: "its own history" };
  if (d.audience.kind === "first-order") return { code: "FIRSTSHOW", why: "first-order offer" };
  if (d.intervalOnly) return { code: "INTERVAL50", why: "interval pre-orders" };
  if (d.kind === "percent") return d.value >= 0.2 ? { code: "DIWALI25", why: "deep percent offer, scaled to 60%" } : { code: "ALLU10", why: "percent offer" };
  return d.minSpend && d.minSpend >= 450 ? { code: "INTERVAL50", why: "flat offer with a high minimum, scaled to 70%" } : { code: "INTERVAL50", why: "flat offer" };
}

/* ---------------- form ---------------- */

export type ScopeKind = "all" | "category" | "items";
export type AudienceKind = "everyone" | "tier" | "first-order";

export interface DiscountForm {
  code: string;
  title: string;
  /** Title follows the rule until the manager edits it. */
  titleAuto: boolean;
  terms: string;
  termsAuto: boolean;
  kind: "percent" | "flat";
  /** Percent as a whole number (10 = 10%), or rupees. */
  value: number | null;
  cap: number | null;
  minSpend: number | null;
  scope: ScopeKind;
  category: ProductCategory;
  items: string[];
  start: string;
  end: string;
  /** Empty = every show. */
  dayParts: DayPart[];
  intervalOnly: boolean;
  audience: AudienceKind;
  tier: TierId;
  listed: boolean;
}

export function blankForm(ds: Dataset): DiscountForm {
  const f: DiscountForm = {
    code: "",
    title: "",
    titleAuto: true,
    terms: "",
    termsAuto: true,
    kind: "percent",
    value: 15,
    cap: 120,
    minSpend: null,
    scope: "all",
    category: "popcorn",
    items: [],
    start: ds.days[ds.today],
    end: isoOfDay(ds, ds.today + 13),
    dayParts: [],
    intervalOnly: false,
    audience: "everyone",
    tier: "gold",
    listed: true,
  };
  return withSuggestions(f);
}

export function formOf(ds: Dataset, d: DiscountDef): DiscountForm {
  const f: DiscountForm = {
    code: d.code,
    title: d.title,
    titleAuto: false,
    terms: d.terms,
    termsAuto: false,
    kind: d.kind,
    value: d.kind === "percent" ? Math.round(d.value * 100) : d.value,
    cap: d.max ?? null,
    minSpend: d.minSpend ?? null,
    scope: d.scope.kind,
    category: d.scope.kind === "category" ? d.scope.category : "popcorn",
    items: d.scope.kind === "items" ? [...d.scope.productIds] : [],
    start: isoOfDay(ds, Math.max(0, d.startDay)),
    end: d.endDay != null ? isoOfDay(ds, d.endDay) : "",
    dayParts: d.dayParts ? [...d.dayParts] : [],
    intervalOnly: d.intervalOnly,
    audience: d.audience.kind,
    tier: d.audience.kind === "tier" ? d.audience.min : "gold",
    listed: d.listed,
  };
  return f;
}

/** A free code derived from another: ALLU10 → ALLU10B, ALLU10C … (A–Z, 0–9, ≤ 16). */
export function nextFreeCode(base: string, taken: Set<string>): string {
  const stem = base.slice(0, CODE_MAX - 2);
  for (const s of "BCDEFGHJKLMNPQRSTUVWXYZ") if (!taken.has(`${stem.slice(0, CODE_MAX - 1)}${s}`)) return `${stem.slice(0, CODE_MAX - 1)}${s}`;
  for (let k = 2; k < 100; k++) if (!taken.has(`${stem}${k}`)) return `${stem}${k}`;
  return stem;
}

/** A duplicate: same rule, a new free code, starting today for the same length of run. */
export function duplicateForm(ds: Dataset, d: DiscountDef, taken: Set<string>): DiscountForm {
  const f = formOf(ds, d);
  f.code = nextFreeCode(d.code, taken);
  f.start = ds.days[ds.today];
  f.end = d.endDay != null ? isoOfDay(ds, ds.today + Math.max(0, d.endDay - Math.max(0, d.startDay))) : "";
  return f;
}

export function suggestTitle(f: Pick<DiscountForm, "kind" | "value" | "cap">): string {
  if (f.value == null || f.value <= 0) return "";
  if (f.kind === "percent") return `${f.value}% off${f.cap ? ` up to ${rupees(f.cap)}` : ""}`;
  return `Flat ${rupees(f.value)} off`;
}

export function suggestTerms(f: DiscountForm, productName?: (id: string) => string): string {
  let what = "On any food order";
  if (f.scope === "category") what = `On ${catShort(f.category)}`;
  if (f.scope === "items" && f.items.length) what = f.items.length === 1 && productName ? `On ${productName(f.items[0])}` : `On ${f.items.length} selected items`;
  if (f.intervalOnly) what = f.scope === "all" ? "Interval pre-orders" : `${what}, interval pre-orders`;
  if (f.audience === "first-order") what = f.scope === "all" && !f.intervalOnly ? "Your first app order" : `${what}, first app order`;
  const parts = [what];
  if (f.minSpend) parts[0] += ` above ${rupees(f.minSpend)}`;
  if (f.audience === "tier") parts.push(`${TIER_LABEL[f.tier]} members and above`);
  if (f.dayParts.length && f.dayParts.length < 4) parts.push(dayPartsText(f.dayParts));
  return parts.join(" · ");
}

export function withSuggestions(f: DiscountForm, productName?: (id: string) => string): DiscountForm {
  return {
    ...f,
    title: f.titleAuto ? suggestTitle(f) : f.title,
    terms: f.termsAuto ? suggestTerms(f, productName) : f.terms,
  };
}

export const CODE_MAX = 16;
export const TITLE_MAX = 40;
export const TERMS_MAX = 72;

export interface FormErrors {
  code?: string;
  title?: string;
  terms?: string;
  value?: string;
  cap?: string;
  minSpend?: string;
  items?: string;
  start?: string;
  end?: string;
}

export function validate(ds: Dataset, f: DiscountForm, opts: { mode: "new" | "edit"; taken: Set<string>; started: boolean }): FormErrors {
  const e: FormErrors = {};
  const code = f.code.trim();
  if (opts.mode === "new") {
    if (!code) e.code = "Enter a code";
    else if (code.length < 4) e.code = "At least 4 characters";
    else if (!/^[A-Z0-9]+$/.test(code)) e.code = "Letters and digits only";
    else if (opts.taken.has(code)) e.code = `${code} is taken (codes stay unique after they end)`;
  }
  if (!f.title.trim()) e.title = "Enter the line guests see";
  if (!f.terms.trim()) e.terms = "Enter the terms line";
  if (f.value == null) e.value = f.kind === "percent" ? "Enter a percentage" : "Enter an amount";
  else if (f.kind === "percent" && (f.value < 1 || f.value > 90)) e.value = "Between 1% and 90%";
  else if (f.kind === "flat" && f.value < 1) e.value = "At least ₹1";
  else if (f.kind === "flat" && f.value > 2000) e.value = "At most ₹2,000";
  if (f.kind === "percent") {
    if (f.value != null && f.value > 30 && (f.cap == null || f.cap <= 0)) e.cap = "Above 30% a cap is required";
    else if (f.cap != null && f.cap < 1) e.cap = "At least ₹1";
  }
  if (f.minSpend != null && f.minSpend < 0) e.minSpend = "Can't be negative";
  else if (f.kind === "flat" && f.value != null && f.minSpend != null && f.minSpend > 0 && f.minSpend <= f.value) e.minSpend = `Must be above the ${rupees(f.value)} off`;
  if (f.scope === "items" && !f.items.length) e.items = "Pick at least one item";
  const start = f.start ? dayOfIso(ds, f.start) : NaN;
  if (!f.start || Number.isNaN(start)) e.start = "Pick a start date";
  else if (!opts.started && start < ds.today) e.start = "Can't start in the past";
  if (f.end) {
    const end = dayOfIso(ds, f.end);
    if (!Number.isNaN(start) && end < start) e.end = "Ends before it starts";
    else if (end < ds.today) e.end = "Must end today or later";
  }
  return e;
}

export type DiscountInput = Omit<DiscountDef, "createdInAdmin" | "createdAt">;

export function defOf(ds: Dataset, f: DiscountForm, base?: DiscountDef): DiscountInput {
  const startDay = base && base.startDay < ds.today ? base.startDay : dayOfIso(ds, f.start);
  const endDay = f.end ? dayOfIso(ds, f.end) : null;
  const status: DiscountStatus = base?.status === "paused" ? "paused" : startDay > ds.today ? "scheduled" : "active";
  const def: DiscountInput = {
    code: f.code.trim(),
    title: f.title.trim(),
    terms: f.terms.trim(),
    kind: f.kind,
    value: f.kind === "percent" ? (f.value ?? 0) / 100 : (f.value ?? 0),
    max: f.kind === "percent" && f.cap ? f.cap : undefined,
    minSpend: f.minSpend ? f.minSpend : undefined,
    listed: f.listed,
    status,
    startDay,
    endDay,
    scope: f.scope === "all" ? { kind: "all" } : f.scope === "category" ? { kind: "category", category: f.category } : { kind: "items", productIds: [...f.items] },
    audience: f.audience === "everyone" ? { kind: "everyone" } : f.audience === "tier" ? { kind: "tier", min: f.tier } : { kind: "first-order" },
    channel: "app",
    dayParts: f.dayParts.length && f.dayParts.length < 4 ? DAY_PARTS.map((p) => p.id).filter((p) => f.dayParts.includes(p)) : null,
    intervalOnly: f.intervalOnly,
  };
  return def;
}

/** What changed, in a few words, for the edit toast ("Now 12% off up to ₹150; ends 31 Dec"). */
export function changeSummary(ds: Dataset, before: DiscountDef, after: DiscountInput): string {
  const out: string[] = [];
  if (offerText(before) !== offerText(after)) out.push(`now ${offerText(after)}`);
  if (conditionsText(before) !== conditionsText(after)) out.push(conditionsText(after).toLowerCase());
  if (before.endDay !== after.endDay) out.push(after.endDay == null ? "no end date" : `ends ${dayShort(ds, after.endDay)}`);
  if (before.listed !== after.listed) out.push(after.listed ? "listed in Offers" : "unlisted");
  if (before.title !== after.title || before.terms !== after.terms) out.push("guest wording updated");
  const s = out.join("; ");
  return s ? s[0].toUpperCase() + s.slice(1) : "No rule changes";
}

export const TIER_OPTIONS = TIER_IDS.map((t) => ({ value: t, label: `${TIER_LABEL[t]} and above` }));

/** ROI as "2.4×", with a true minus when the code loses money ("−1.3×"). */
export function roiText(v: number): string {
  return v < 0 ? `${F.MINUS}${F.ratio(-v, 1)}` : F.ratio(v, 1);
}
