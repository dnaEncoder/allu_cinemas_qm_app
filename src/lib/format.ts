/* Formatting helpers. All amounts are whole rupees. All times are app-time ms. */

const inrFormatter = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** ₹1,265 — rupee glyph, Indian grouping, no decimals. Negative → "−₹30". */
export function formatINR(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "−" : "";
  return `${sign}₹${inrFormatter.format(Math.abs(rounded))}`;
}

/** Signed delta for option rows: "+₹60", "−₹30", "" for 0. */
export function formatDelta(amount: number): string {
  if (amount === 0) return "";
  return amount > 0 ? `+${formatINR(amount)}` : formatINR(amount);
}

/** "8:47 PM", or "8:47:05 PM" with `{ seconds: true }` (demo-speed timelines where steps share a minute). */
export function formatClock(ms: number, opts?: { seconds?: boolean }): string {
  return new Date(ms)
    .toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: opts?.seconds ? "2-digit" : undefined, hour12: true })
    .replace("am", "AM")
    .replace("pm", "PM");
}

/** "12 Dec" or "Today" / "Yesterday" relative to `now`. */
export function formatDay(ms: number, now: number): string {
  const d = new Date(ms);
  const n = new Date(now);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(n) - startOf(d)) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Countdown "04:12" (mm:ss) or "1:04:12" over an hour. Clamped at 0. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "about 4 min", "under a minute" */
export function formatMinutes(ms: number): string {
  const min = Math.ceil(Math.max(0, ms) / 60_000);
  if (min <= 1) return "under a minute";
  return `${min} min`;
}

/** "just now", "5 min ago", "2 h ago", else the day. */
export function formatRelative(ms: number, now: number): string {
  const diff = now - ms;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h ago`;
  return formatDay(ms, now);
}

/** "2h 57m" */
export function formatRuntime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** "1,240" for points. */
export function formatPoints(points: number): string {
  return inrFormatter.format(Math.round(points));
}

/** "Good evening" for the given clock time. */
export function greetingFor(ms: number): string {
  const h = new Date(ms).getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** "1 item" / "3 items" */
export function pluralise(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
