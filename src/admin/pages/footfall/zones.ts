/* Zone vocabulary and registry-backed zone figures for the Footfall page. */
import { useMemo } from "react";
import { ZONE_LABEL } from "../../data/floorplan";
import type { ZoneId } from "../../data/types";
import { useBreakdown } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { SLOT_MIN, slotLabelMin } from "./floorData";

export type FloorMode = "heat" | "occupancy" | "dwell";

/** Walking order through the building: the natural row order for tables and the heatmap. */
export const ZONE_ORDER: ZoneId[] = ["entrance", "ticket_check", "lobby", "concession_queue", "counter_pickup", "lounge", "washrooms", "corridor_a", "corridor_b"];
const LONG_LABEL: Record<ZoneId, string> = {
  entrance: "Entrance",
  ticket_check: "Ticket check",
  lobby: "Lobby",
  concession_queue: "Concession queue",
  counter_pickup: "Counter 3 pickup",
  lounge: "Lounge",
  washrooms: "Washrooms",
  corridor_a: "Corridor, Screens 1–2",
  corridor_b: "Corridor, Screens 3–4",
};
export function zoneName(z: string): string {
  return LONG_LABEL[z as ZoneId] ?? ZONE_LABEL[z as ZoneId] ?? z;
}

export function slotRange(slot: number): string {
  const a = slotLabelMin(slot);
  return `${F.minuteOfDay(a)} – ${F.minuteOfDay(a + SLOT_MIN)}`;
}

export interface ZoneFigures {
  mean: Partial<Record<string, number>>;
  peak: Partial<Record<string, number>>;
  dwell: Partial<Record<string, number>>;
}

/** Whole-range zone figures straight from the registry (one number everywhere). */
export function useZoneFigures(): ZoneFigures {
  const mean = useBreakdown("zone_occupancy", "zone", { noCompare: true });
  const peak = useBreakdown("zone_occupancy_peak", "zone", { noCompare: true });
  const dwell = useBreakdown("zone_dwell", "zone", { noCompare: true });
  return useMemo(() => {
    const rec = (rows: typeof mean) => Object.fromEntries(rows.filter((r) => r.value != null).map((r) => [r.key, r.value!]));
    return { mean: rec(mean), peak: rec(peak), dwell: rec(dwell) };
  }, [mean, peak, dwell]);
}

