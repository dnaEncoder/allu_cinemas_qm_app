/* Small pure helpers for the account area (phone formatting, member id, grouping). */
import type { LoyaltyActivity } from "@/types";

/** Keep the 10 national digits of an Indian mobile (drops +91 / 0 prefixes and formatting). */
export function phoneDigits(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
  if (d.length > 10 && d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 10);
}

/** "98480 12345" (Indian mobile grouping). Partial input formats as it is typed. */
export function formatPhone(digits: string): string {
  const d = phoneDigits(digits);
  return d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
}

/** Indian mobiles are 10 digits starting 6–9. */
export function isValidMobile(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits);
}

/** Member id printed on the card, derived from the phone so it is stable: "ALU 4801 2345". */
export function memberIdFor(phone: string | null): string {
  const d = phone ? phoneDigits(phone) : "";
  if (d.length < 8) return "ALU GUEST";
  const tail = d.slice(-8);
  return `ALU ${tail.slice(0, 4)} ${tail.slice(4)}`;
}

export function memberQrValue(memberId: string): string {
  return `CINEFLOW|MEMBER|${memberId.replace(/\s/g, "")}`;
}

/** Group activity (newest first) by calendar month: [{ label: "December 2026", items }]. */
export function groupByMonth(items: LoyaltyActivity[], now: number): { key: string; label: string; items: LoyaltyActivity[] }[] {
  const out: { key: string; label: string; items: LoyaltyActivity[] }[] = [];
  const thisYear = new Date(now).getFullYear();
  for (const it of [...items].sort((a, b) => b.at - a.at)) {
    const d = new Date(it.at);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    let bucket = out[out.length - 1];
    if (!bucket || bucket.key !== key) {
      const label = d.toLocaleDateString("en-IN", d.getFullYear() === thisYear ? { month: "long" } : { month: "long", year: "numeric" });
      bucket = { key, label, items: [] };
      out.push(bucket);
    }
    bucket.items.push(it);
  }
  return out;
}

/** "8 Dec" style short date. */
export function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Days left until `ms`, rounded up, never negative. */
export function daysUntil(ms: number, now: number): number {
  return Math.max(0, Math.ceil((ms - now) / 86_400_000));
}
