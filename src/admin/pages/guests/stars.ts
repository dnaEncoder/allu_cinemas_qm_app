/* Star scale for the ratings chart: colours, labels and small sums. */
import type { StarCounts } from "./model";

/** Index 0 = 1★ … 4 = 5★. Step sign: + gold arm (low), − navy arm (high). 3★ is the neutral grey,
    which stays visible on the white Lobby card where the diverging mid would vanish. */
export const STEP = [3, 2, 0, -2, -3];
export const STAR_COLOR = ["var(--viz-div-pos-3)", "var(--viz-div-pos-2)", "var(--viz-other)", "var(--viz-div-neg-2)", "var(--viz-div-neg-3)"];
export const STAR_LABEL = ["1★", "2★", "3★", "4★", "5★"];

export function sum(c: StarCounts): number {
  return c[0] + c[1] + c[2] + c[3] + c[4];
}

export function meanOf(c: StarCounts): number | null {
  const n = sum(c);
  return n ? (c[0] + 2 * c[1] + 3 * c[2] + 4 * c[3] + 5 * c[4]) / n : null;
}
