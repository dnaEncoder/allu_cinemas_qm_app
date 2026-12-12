/* Admin number and time formatting. Indian compact units (₹12.4K, ₹1.24L, ₹1.1Cr),
   m:ss durations, pp for percentage-point deltas. Pure functions, no React. */

const IN0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const IN1 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const IN2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const MINUS = "−";
export const DASH = "–";

function sign(v: number, signed?: boolean): string {
  if (v < 0) return MINUS;
  return signed && v > 0 ? "+" : "";
}

/** Strip a trailing ".0" / ".00" so compact figures stay calm (₹12K not ₹12.0K). */
function trimZeros(s: string): string {
  return s.replace(/\.0+(?=[A-Za-z]|$)/, "").replace(/(\.\d*?)0+(?=[A-Za-z]|$)/, "$1");
}

/** Compact Indian number without the currency glyph: 950 · 12.4K · 1.24L · 34.8L · 1.1Cr. */
export function compactIN(v: number, opts?: { trim?: boolean }): string {
  const a = Math.abs(v);
  let s: string;
  if (a < 1_000) s = IN0.format(Math.round(a));
  else if (a < 100_000) s = (a / 1_000).toFixed(a < 10_000 ? 1 : 1) + "K";
  else if (a < 10_000_000) s = (a / 100_000).toFixed(a < 1_000_000 ? 2 : 1) + "L";
  else s = (a / 10_000_000).toFixed(a < 100_000_000 ? 2 : 1) + "Cr";
  if (opts?.trim !== false && a >= 1_000) s = trimZeros(s);
  return s;
}

/** ₹1,18,400 (full, Indian grouping, whole rupees). */
export function inr(v: number, opts?: { signed?: boolean }): string {
  return `${sign(Math.round(v), opts?.signed)}₹${IN0.format(Math.abs(Math.round(v)))}`;
}
/** ₹12.4K · ₹1.24L · ₹1.1Cr (whole rupees below 1,000). */
export function inrCompact(v: number, opts?: { signed?: boolean }): string {
  return `${sign(v, opts?.signed)}₹${compactIN(v)}`;
}
/** ₹37.59 */
export function inr2(v: number, opts?: { signed?: boolean }): string {
  return `${sign(v, opts?.signed)}₹${IN2.format(Math.abs(v))}`;
}
/** ₹104.3 (one decimal, for per-head figures that need it). */
export function inr1(v: number, opts?: { signed?: boolean }): string {
  return `${sign(v, opts?.signed)}₹${IN1.format(Math.abs(v))}`;
}

/** 0.934 → "93.4%" (dp default 1). */
export function pct(v: number, dp = 1, opts?: { signed?: boolean }): string {
  const x = v * 100;
  return `${sign(Number(x.toFixed(dp)), opts?.signed)}${Math.abs(x).toFixed(dp)}%`;
}
/** Percentage-point delta: 0.021 → "+2.1pp". */
export function pp(v: number, dp = 1): string {
  const x = v * 100;
  const r = Number(x.toFixed(dp));
  return `${sign(r, true)}${Math.abs(x).toFixed(dp)}pp`;
}

/** 29412 → "29,412" */
export function count(v: number, opts?: { signed?: boolean }): string {
  const r = Math.round(v);
  return `${sign(r, opts?.signed)}${IN0.format(Math.abs(r))}`;
}
/** Compact count: 1,284 · 12.9K · 1.2L */
export function countCompact(v: number): string {
  return Math.abs(v) < 10_000 ? count(v) : `${sign(v)}${compactIN(v)}`;
}
/** One decimal: 2.4 */
export function dec1(v: number, opts?: { signed?: boolean }): string {
  return `${sign(Number(v.toFixed(1)), opts?.signed)}${Math.abs(v).toFixed(1)}`;
}
/** Two decimals: 0.42 */
export function dec2(v: number, opts?: { signed?: boolean }): string {
  return `${sign(Number(v.toFixed(2)), opts?.signed)}${Math.abs(v).toFixed(2)}`;
}

/** Milliseconds → "6:12" (m:ss); "1:04:12" past an hour. */
export function mss(ms: number, opts?: { signed?: boolean }): string {
  const total = Math.round(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const body = h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  return `${sign(Math.round(ms / 1000), opts?.signed)}${body}`;
}
/** Minutes → "3:25" (h:mm). */
export function hmm(minutes: number): string {
  const m = Math.round(Math.abs(minutes));
  return `${minutes < 0 ? MINUS : ""}${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}
/** Minutes → "14 min" / "1 h 20 min". */
export function minutesLabel(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}
/** Hours → "412 h" / "41.5 h" */
export function hours(h: number): string {
  return `${h >= 100 ? IN0.format(Math.round(h)) : IN1.format(h).replace(/\.0$/, "")} h`;
}

/** 4.4217 → "4.42 ★" */
export function rating(v: number, opts?: { signed?: boolean }): string {
  return `${sign(Number(v.toFixed(2)), opts?.signed)}${Math.abs(v).toFixed(2)} ★`;
}
/** 2.4137 → "2.4×" */
export function ratio(v: number, dp = 1, opts?: { signed?: boolean }): string {
  return `${sign(Number(v.toFixed(dp)), opts?.signed)}${Math.abs(v).toFixed(dp)}×`;
}
/** ₹/min */
export function inrPerMin(v: number): string {
  return `${inr(v)}/min`;
}
/** ₹/h */
export function inrPerHour(v: number): string {
  return `${inrCompact(v)}/h`;
}
export function days(v: number): string {
  return `${v.toFixed(v < 10 ? 1 : 0)} days`;
}

/* ---------- Dates and times ---------- */

/** "7:42 PM" */
export function clock(ms: number): string {
  return new Date(ms)
    .toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })
    .replace(/\s?am$/i, " AM")
    .replace(/\s?pm$/i, " PM");
}
/** "19:42" */
export function clock24(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
/** Minutes from midnight → "7:30 PM" (wraps past midnight). */
export function minuteOfDay(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
/** Hour of day → "7 PM" */
export function hourLabel(h: number): string {
  const x = ((h % 24) + 24) % 24;
  const h12 = x % 12 === 0 ? 12 : x % 12;
  return `${h12} ${x < 12 ? "AM" : "PM"}`;
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "13 Oct" from ms or ISO date. */
export function dateShort(x: number | string): string {
  const d = typeof x === "string" ? isoToDate(x) : new Date(x);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
/** "Fri 11 Dec" */
export function dateWithDay(x: number | string): string {
  const d = typeof x === "string" ? isoToDate(x) : new Date(x);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
/** "13 Oct – 9 Nov" (same month: "3 – 9 Nov") */
export function dateRange(from: number | string, to: number | string): string {
  const a = typeof from === "string" ? isoToDate(from) : new Date(from);
  const b = typeof to === "string" ? isoToDate(to) : new Date(to);
  if (a.getTime() === b.getTime() || (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate())) return dateShort(a.getTime());
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()} ${DASH} ${b.getDate()} ${MONTHS[b.getMonth()]}`;
  return `${dateShort(a.getTime())} ${DASH} ${dateShort(b.getTime())}`;
}
export function weekdayShort(wd: number): string {
  return WEEKDAYS[wd];
}
export function monthShort(m: number): string {
  return MONTHS[m];
}
/** "2026-12-11" → local Date at midnight. */
export function isoToDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
/** Local Date → "2026-12-11" */
export function dateToIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ---------- Axis ticks ---------- */

/** Axis tick formatter for a unit: compact past 10,000, one style per axis. */
export function tickFormatter(unit: "inr" | "count" | "pct" | "duration" | "rating" | "ratio" | "plain", max: number): (v: number) => string {
  switch (unit) {
    case "inr":
      return max >= 10_000 ? (v) => `₹${compactIN(v)}` : (v) => inr(v);
    case "count":
      return max >= 10_000 ? (v) => compactIN(v) : (v) => count(v);
    case "pct":
      return (v) => `${Math.round(v * 100)}%`;
    case "duration":
      return (v) => mss(v);
    case "rating":
      return (v) => v.toFixed(1);
    case "ratio":
      return (v) => `${v.toFixed(1)}×`;
    default:
      return max >= 10_000 ? (v) => compactIN(v) : (v) => count(v);
  }
}
