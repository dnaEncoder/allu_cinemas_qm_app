/* Calendar for the 91-day window: day 0 = oldest, day 90 = today (local time). */
import { dateToIso, isoToDate } from "../metrics/format";

export const WINDOW_DAYS = 91;
export const TODAY_IDX = WINDOW_DAYS - 1;
export const MIN_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
/** Trading day: doors 10:00, last interval ends after midnight; the day's buckets run 10:00 → 02:00. */
export const TRADING_START_MIN = 10 * 60;
export const TRADING_END_MIN = 26 * 60;

export interface Calendar {
  todayIso: string;
  days: string[];
  dayStart: number[];
  weekday: number[];
}

export function buildCalendar(todayIso: string): Calendar {
  const today = isoToDate(todayIso);
  const days: string[] = [];
  const dayStart: number[] = [];
  const weekday: number[] = [];
  for (let i = 0; i < WINDOW_DAYS; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (TODAY_IDX - i));
    days.push(dateToIso(d));
    dayStart.push(d.getTime());
    weekday.push(d.getDay());
  }
  return { todayIso, days, dayStart, weekday };
}

/** Local ms for a day index plus minutes from midnight (handles > 1440 for after midnight). */
export function atMin(cal: Pick<Calendar, "dayStart">, day: number, minutes: number): number {
  const base = new Date(cal.dayStart[day]);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, minutes, 0, 0).getTime();
}

/** Day index of an ISO date inside the window, or -1. */
export function dayIndexOf(cal: Pick<Calendar, "days">, iso: string): number {
  return cal.days.indexOf(iso);
}

/** Minutes from the day's midnight for a timestamp on that day (or after midnight → > 1440). */
export function minuteOf(cal: Pick<Calendar, "dayStart">, day: number, ms: number): number {
  return Math.round((ms - cal.dayStart[day]) / MIN_MS);
}

/** Week key: day index of the Monday that starts the week (may be negative for the first partial week). */
export function weekStartOf(weekday: number[], day: number): number {
  const wd = weekday[day];
  const offset = (wd + 6) % 7; // Monday = 0
  return day - offset;
}

export { dateToIso, isoToDate };
