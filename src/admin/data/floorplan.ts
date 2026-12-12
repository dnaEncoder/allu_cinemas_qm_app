/* Schematic Kokapet lobby plan on a 40 × 24 grid (not to scale). Zone paths and the heat-grid mask
   feed the FloorPlan chart (Stream B owns its presentation). */
import type { ZoneId } from "./types";

export const FLOOR_COLS = 40;
export const FLOOR_ROWS = 24;

export interface ZoneGeom {
  id: ZoneId;
  label: string;
  /** SVG path in grid units. */
  path: string;
  labelAt: [number, number];
  /** Axis-aligned rect [x0, y0, x1, y1] used for the heat mask (grid units). */
  rect: [number, number, number, number];
}

export const ZONES: ZoneGeom[] = [
  { id: "counter_pickup", label: "Counter", path: "M1 2H5V15H1Z", labelAt: [3, 8.5], rect: [1, 2, 5, 15] },
  { id: "concession_queue", label: "Queue", path: "M5 3H11V15H5Z", labelAt: [8, 9], rect: [5, 3, 11, 15] },
  { id: "corridor_a", label: "Screens 1–2", path: "M11 1H21.5V5H11Z", labelAt: [16.25, 3], rect: [11, 1, 21.5, 5] },
  { id: "corridor_b", label: "Screens 3–4", path: "M21.5 1H32V5H21.5Z", labelAt: [26.75, 3], rect: [21.5, 1, 32, 5] },
  { id: "lobby", label: "Lobby", path: "M11 5H32V16H11Z", labelAt: [21.5, 10.5], rect: [11, 5, 32, 16] },
  { id: "lounge", label: "Lounge", path: "M32 5H39V15H32Z", labelAt: [35.5, 10], rect: [32, 5, 39, 15] },
  { id: "washrooms", label: "Washrooms", path: "M32 15H39V21H32Z", labelAt: [35.5, 18], rect: [32, 15, 39, 21] },
  { id: "ticket_check", label: "Ticket check", path: "M15 16H28V19.5H15Z", labelAt: [21.5, 17.75], rect: [15, 16, 28, 19.5] },
  { id: "entrance", label: "Entrance", path: "M18 19.5H25V23H18Z", labelAt: [21.5, 21.25], rect: [18, 19.5, 25, 23] },
];

export const WALLS = "M1 2H5V3H11V1H32V5H39V21H32V16H28V19.5H25V23H18V19.5H15V16H11V15H1Z";

export const ZONE_IDS: ZoneId[] = ZONES.map((z) => z.id);
export const ZONE_LABEL: Record<ZoneId, string> = Object.fromEntries(ZONES.map((z) => [z.id, z.label])) as Record<ZoneId, string>;

/** Zone owning each grid cell (row-major), or null outside the plan. */
export const CELL_ZONE: (ZoneId | null)[] = (() => {
  const out: (ZoneId | null)[] = new Array(FLOOR_COLS * FLOOR_ROWS).fill(null);
  for (let r = 0; r < FLOOR_ROWS; r++)
    for (let c = 0; c < FLOOR_COLS; c++) {
      const cx = c + 0.5;
      const cy = r + 0.5;
      const z = ZONES.find((g) => cx >= g.rect[0] && cx < g.rect[2] && cy >= g.rect[1] && cy < g.rect[3]);
      out[r * FLOOR_COLS + c] = z ? z.id : null;
    }
  return out;
})();

/** Hot spots inside zones (grid units): where people actually stand. */
export const HOTSPOTS: Partial<Record<ZoneId, [number, number, number][]>> = {
  concession_queue: [
    [6, 5, 1.6],
    [7.5, 8, 1.8],
    [9, 12, 1.8],
  ],
  counter_pickup: [[3, 6, 1.4]],
  lobby: [
    [14, 9, 3],
    [21.5, 12, 3.5],
    [27, 8, 2.6],
  ],
  lounge: [[35.5, 9, 2.2]],
  washrooms: [[35.5, 18, 1.6]],
  ticket_check: [[21.5, 17.5, 2]],
  entrance: [[21.5, 21, 1.6]],
  corridor_a: [[16, 3, 2.5]],
  corridor_b: [[27, 3, 2.5]],
};
