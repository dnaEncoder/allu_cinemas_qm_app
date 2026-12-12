/* Small helpers shared by the Guests & Loyalty panels. */
import { UserX } from "lucide-react";
import { useAdminData } from "../../metrics/hooks";
import type { Filters, MetricValue, TimeGrain } from "../../metrics/types";
import { useGlobalParams } from "../../state/filters";

/** Walk-up only: no guest identity anywhere in the slice. */
export function isWalkupOnly(f: Filters): boolean {
  return f.channels.length > 0 && f.channels.every((c) => c === "walkup");
}

export function useWalkupOnly(): boolean {
  return isWalkupOnly(useAdminData().filters);
}

/** Panel props for the walk-up state: an empty frame that says why, with a way out. */
export function useWalkupEmpty() {
  const walkup = useWalkupOnly();
  const [, update] = useGlobalParams();
  return walkup
    ? {
        empty: { title: "No guest identity on walk-up sales", body: "Guest metrics come from the app. Add the app channels to the channel filter to see them.", icon: UserX },
        onClearFilters: () => update({ ch: [] }),
        // Spread after the panel's own props: no data takeaway, dead toggle or export over an empty frame.
        takeaway: "Walk-up sales carry no guest identity",
        footnote: undefined,
        controls: undefined,
        csv: undefined,
        exploreHref: undefined,
      }
    : {};
}

/** Bucket for per-period guest charts: hours for one day, days up to two weeks, weeks beyond. */
export function bucketGrain(f: Filters, today: number): TimeGrain {
  const len = Math.min(f.to, today) - f.from + 1;
  return len <= 1 ? "hour" : len <= 14 ? "day" : "week";
}

export function grainNoun(g: TimeGrain, n = 2): string {
  const w = g === "hour" ? "hour" : g === "day" ? "day" : "week";
  return n === 1 ? w : `${w}s`;
}

/** "(+1.2pp vs 13 Oct – 9 Nov)", "(no change vs …)", or "" without a comparison. */
export function vsText(m: MetricValue, compareLabel: string | null): string {
  if (!m.delta || m.delta.cur == null || m.delta.prev == null || !compareLabel) return "";
  const t = m.delta.text;
  // Some formats (ratings) print unsigned deltas; the direction must still read.
  const signed = /^[0-9₹]/.test(t) ? `${m.delta.dir === "down" ? "−" : "+"}${t}` : t;
  return ` (${m.delta.noChange ? "no change" : signed} ${compareLabel})`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return n === 1 ? one : many;
}
