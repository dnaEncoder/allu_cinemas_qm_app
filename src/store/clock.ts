import type { AppState } from "./types";

/** App time: real time plus the demo clock offset. */
export function appNow(state: Pick<AppState, "clockOffsetMs">): number {
  return Date.now() + state.clockOffsetMs;
}
