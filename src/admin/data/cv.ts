/* Simulated computer-vision layer (plan §6.3 step 10). Derived from the same admits, walk-up queue
   and orders as the rest of the dataset, then blurred, so CV numbers reconcile with BO and CTR
   (capture rate, app deflection, dwell-to-spend) instead of being painted on.
   Clearly a preview: every UI surface labels CV as simulated. */
import { atMin, MIN_MS, TODAY_IDX, type Calendar } from "./calendar";
import { CELL_ZONE, FLOOR_COLS, FLOOR_ROWS, HOTSPOTS, ZONE_IDS } from "./floorplan";
import { clamp, streamFor } from "./rng";
import type { CvBucket, CvConcessionFunnel, CvFlow, CvHealth, CvHeatFrame, CvQueueBucket, OrderFact, ShowFact, ZoneId } from "./types";

/** CV day: 10:00 → 02:00 (960 minutes). */
export const CV_START_MIN = 10 * 60;
export const CV_MINUTES = 16 * 60;
export const FINE_BUCKET = 5;
export const COARSE_BUCKET = 15;

export interface WalkupParty {
  showIdx: number;
  joinAt: number;
  /** Reached the counter (reached) or left the queue (abandoned). */
  leaveAt: number;
  reached: boolean;
  purchased: boolean;
  units: number;
  /** People standing in line for this party (CV counts people, not orders). */
  people: number;
}

export interface CvAccum {
  zones: CvBucket[];
  queue: CvQueueBucket[];
  funnel: CvConcessionFunnel[];
  flows: CvFlow[];
  health: CvHealth[];
  /** Per-day 15-min zone occupancy means (zone → 64 values), for heat frames. */
  zoneDays: Map<number, Record<ZoneId, Float64Array>>;
}

interface DayInput {
  seed: number;
  cal: Calendar;
  day: number;
  shows: ShowFact[];
  showBase: number;
  drafts: OrderFact[];
  parties: WalkupParty[];
  cvDip: boolean;
  reconLow: boolean;
  /** 5-minute buckets (last 7 days and today) instead of 15. */
  fine: boolean;
  acc: CvAccum;
}

export function genCvDay(inp: DayInput): void {
  const { cal, day, shows, parties, acc } = inp;
  const r = streamFor(inp.seed, cal.days[day], "cv");
  const t0 = atMin(cal, day, CV_START_MIN);
  const M = CV_MINUTES;
  const minuteOf = (ms: number) => Math.floor((ms - t0) / MIN_MS);

  // Per-minute occupancy diff arrays per zone, and entries per minute.
  const diff: Record<ZoneId, Float64Array> = Object.fromEntries(ZONE_IDS.map((z) => [z, new Float64Array(M + 2)])) as Record<ZoneId, Float64Array>;
  const entries = new Float64Array(M + 1);
  const lobbyDwellSum = new Float64Array(M + 1);
  const lobbyDwellN = new Float64Array(M + 1);
  const addSpan = (z: ZoneId, fromMs: number, toMs: number, weight = 1) => {
    const a = clamp(minuteOf(fromMs), 0, M);
    const b = clamp(minuteOf(toMs), 0, M);
    if (b <= a) return;
    diff[z][a] += weight;
    diff[z][b] -= weight;
  };

  const recon = inp.reconLow ? 0.91 : 1.06 + r.normal(0, 0.018);
  let entriesTotal = 0;
  let admitsTotal = 0;
  for (const sh of shows) {
    if (sh.cancelled || sh.admits === 0) continue;
    admitsTotal += sh.admits;
    const people = Math.round(sh.admits * recon);
    entriesTotal += people;
    const corridor: ZoneId = sh.screen <= 2 ? "corridor_a" : "corridor_b";
    const step = people > 60 ? 2 : 1; // sample every other person on big shows, weight 2
    for (let i = 0; i < people; i += step) {
      const w = Math.min(step, people - i);
      const dwell = clamp(sh.lobbyDwellMin * r.lognormal(0.45), 1.5, 45);
      const toCorridor = sh.startAt - r.range(-3, 5) * MIN_MS;
      const arrive = toCorridor - dwell * MIN_MS;
      const am = clamp(minuteOf(arrive), 0, M);
      entries[am] += w;
      lobbyDwellSum[am] += dwell * w;
      lobbyDwellN[am] += w;
      addSpan("entrance", arrive - 0.5 * MIN_MS, arrive, w);
      addSpan("ticket_check", arrive, arrive + 0.9 * MIN_MS, w);
      const u = r.next();
      if (u < 0.17) addSpan("lounge", arrive + MIN_MS, toCorridor, w);
      else if (u < 0.23) {
        addSpan("washrooms", arrive + MIN_MS, arrive + 5 * MIN_MS, w);
        addSpan("lobby", arrive + 5 * MIN_MS, toCorridor, w);
      } else addSpan("lobby", arrive + MIN_MS, toCorridor, w);
      addSpan(corridor, toCorridor, toCorridor + 1.5 * MIN_MS, w);
      // Interval: ~45% come out.
      if (r.chance(0.45)) {
        const out = sh.intervalStartAt + r.range(0.5, 4) * MIN_MS;
        const back = Math.min(sh.intervalEndAt - 0.5 * MIN_MS, out + r.range(4, 11) * MIN_MS);
        const v = r.next();
        addSpan(corridor, out - 0.8 * MIN_MS, out, w);
        addSpan(v < 0.3 ? "washrooms" : v < 0.4 ? "lounge" : "lobby", out, back, w);
        addSpan(corridor, back, back + 0.8 * MIN_MS, w);
      }
      // Exit at the end.
      addSpan(corridor, sh.endAt, sh.endAt + 2 * MIN_MS, w);
      addSpan("entrance", sh.endAt + 2 * MIN_MS, sh.endAt + 3 * MIN_MS, w);
    }
  }

  // Queue: one person per party in line (samples every 30 s for mean and peak).
  const S = M * 2;
  const qdiff = new Float64Array(S + 2);
  for (const p of parties) {
    const a = clamp(Math.floor((p.joinAt - t0) / 30_000), 0, S);
    const b = clamp(Math.floor((p.leaveAt - t0) / 30_000), 0, S);
    if (b > a) {
      qdiff[a] += p.people;
      qdiff[b] -= p.people;
    }
    addSpan("concession_queue", p.joinAt, p.leaveAt + (p.reached ? 1.2 * MIN_MS : 0), p.people);
  }
  const qlen = new Float64Array(S + 1);
  let run = 0;
  for (let s = 0; s <= S; s++) {
    run += qdiff[s];
    qlen[s] = run;
  }
  // Pickup waiting at the counter.
  for (const o of inp.drafts) {
    if (o.channel !== "app-pickup" || o.cancelledAt != null || o.doneAt == null) continue;
    addSpan("counter_pickup", o.doneAt - r.range(0.6, 2.4) * MIN_MS, o.doneAt + 0.3 * MIN_MS, 1);
  }

  // Integrate the per-minute arrays.
  const occ: Record<ZoneId, Float64Array> = {} as Record<ZoneId, Float64Array>;
  for (const z of ZONE_IDS) {
    const a = new Float64Array(M + 1);
    let s = 0;
    for (let m = 0; m <= M; m++) {
      s += diff[z][m];
      a[m] = Math.max(0, s);
    }
    occ[z] = a;
  }

  // Buckets.
  const B = inp.fine ? FINE_BUCKET : COARSE_BUCKET;
  const DWELL_BASE: Record<ZoneId, number> = {
    entrance: 25,
    ticket_check: 50,
    lobby: 0,
    concession_queue: 0,
    counter_pickup: 95,
    lounge: 760,
    washrooms: 260,
    corridor_a: 85,
    corridor_b: 85,
  };
  const coverage = inp.cvDip ? r.range(0.7, 0.78) : r.range(0.965, 1);
  for (let m0 = 0; m0 < M; m0 += B) {
    const t = CV_START_MIN + m0;
    // Queue bucket.
    let sum = 0;
    let peak = 0;
    for (let s = m0 * 2; s < (m0 + B) * 2; s++) {
      sum += qlen[s];
      if (qlen[s] > peak) peak = qlen[s];
    }
    const lenMean = sum / (B * 2);
    const waits: number[] = [];
    let joined = 0;
    let abandoned = 0;
    let reached = 0;
    const lo = t0 + m0 * MIN_MS;
    const hi = lo + B * MIN_MS;
    for (const p of parties) {
      if (p.joinAt < lo || p.joinAt >= hi) continue;
      joined++;
      if (p.reached) {
        reached++;
        waits.push((p.leaveAt - p.joinAt) / 1000);
      } else abandoned++;
    }
    waits.sort((a, b) => a - b);
    acc.queue.push({
      day,
      t,
      len: B,
      lenMean: Math.round(lenMean * 100) / 100,
      lenPeak: peak,
      waitMedianSec: waits.length ? Math.round(waits[Math.floor((waits.length - 1) / 2)]) : 0,
      waitP90Sec: waits.length ? Math.round(waits[Math.min(waits.length - 1, Math.floor(waits.length * 0.9))]) : 0,
      joined,
      abandoned,
      reachedCounter: reached,
    });
    // Zone buckets.
    for (const z of ZONE_IDS) {
      const a = occ[z];
      let zs = 0;
      let zp = 0;
      for (let m = m0; m < m0 + B; m++) {
        zs += a[m];
        if (a[m] > zp) zp = a[m];
      }
      const mean = zs / B;
      let ent = 0;
      let dwell = DWELL_BASE[z];
      if (z === "entrance") for (let m = m0; m < m0 + B; m++) ent += entries[m];
      if (z === "lobby") {
        let ds = 0;
        let dn = 0;
        for (let m = m0; m < m0 + B; m++) {
          ds += lobbyDwellSum[m];
          dn += lobbyDwellN[m];
        }
        dwell = dn ? (ds / dn) * 60 * 0.82 : 0;
      }
      if (z === "concession_queue") dwell = waits.length ? waits[Math.floor((waits.length - 1) / 2)] : 0;
      acc.zones.push({
        day,
        t,
        len: B,
        zone: z,
        occupancyMean: Math.round(mean * 10) / 10,
        occupancyPeak: Math.round(Math.max(zp, mean) * (1 + 0.08 * r.next())),
        dwellMedianSec: mean > 0.05 ? Math.round(dwell * r.lognormal(0.08)) : 0,
        entries: Math.round(ent),
      });
    }
  }

  // 15-min zone means for heat frames.
  const z15 = {} as Record<ZoneId, Float64Array>;
  for (const z of ZONE_IDS) {
    const a = new Float64Array(M / COARSE_BUCKET);
    for (let k = 0; k < a.length; k++) {
      let s = 0;
      for (let m = k * 15; m < k * 15 + 15; m++) s += occ[z][m];
      a[k] = s / 15;
    }
    z15[z] = a;
  }
  acc.zoneDays.set(day, z15);

  // Concession funnel per show (parties).
  const byShow = new Map<number, { joined: number; reached: number; abandoned: number; purchased: number }>();
  for (const p of parties) {
    const e = byShow.get(p.showIdx) ?? { joined: 0, reached: 0, abandoned: 0, purchased: 0 };
    e.joined++;
    if (p.reached) e.reached++;
    else e.abandoned++;
    if (p.purchased) e.purchased++;
    byShow.set(p.showIdx, e);
  }
  shows.forEach((sh, si) => {
    const showIdx = inp.showBase + si;
    const e = byShow.get(showIdx) ?? { joined: 0, reached: 0, abandoned: 0, purchased: 0 };
    const parties2 = Math.max(1, Math.round((sh.admits * recon) / 2.1));
    const approached = Math.max(e.joined, Math.round(e.joined / r.range(0.64, 0.76)));
    const passed = Math.max(approached, Math.min(parties2, Math.round(approached / r.range(0.38, 0.5))));
    acc.funnel.push({ showIdx, day, passed: sh.admits ? passed : 0, approached, joined: e.joined, reachedCounter: e.reached, abandoned: e.abandoned, purchased: e.purchased });
  });

  // Flows (people): ticket check → {queue, lounge, washrooms, straight to screen} → {screen, exit}.
  const E = entriesTotal;
  const joinedPeople = Math.round(parties.length * 1.35);
  const lounge = Math.round(E * r.range(0.14, 0.19));
  const wash = Math.round(E * r.range(0.05, 0.08));
  const direct = Math.max(0, E - joinedPeople - lounge - wash);
  const leave = (n: number, p: number) => Math.round(n * p);
  const fl: [ZoneId, ZoneId | "screen" | "exit", number][] = [
    ["ticket_check", "concession_queue", joinedPeople],
    ["ticket_check", "lounge", lounge],
    ["ticket_check", "washrooms", wash],
    ["ticket_check", "lobby", direct],
    ["concession_queue", "screen", joinedPeople - leave(joinedPeople, 0.025)],
    ["concession_queue", "exit", leave(joinedPeople, 0.025)],
    ["lounge", "screen", lounge - leave(lounge, 0.03)],
    ["lounge", "exit", leave(lounge, 0.03)],
    ["washrooms", "screen", wash - leave(wash, 0.01)],
    ["washrooms", "exit", leave(wash, 0.01)],
    ["lobby", "screen", direct - leave(direct, 0.012)],
    ["lobby", "exit", leave(direct, 0.012)],
  ];
  for (const [from, to, count] of fl) acc.flows.push({ day, from, to, count });

  acc.health.push({ day, coverage: Math.round(coverage * 1000) / 1000, entries: entriesTotal, admits: admitsTotal });
}

/** Heat frames for today and a typical-day composite (mean of the 28 days before today). */
export function finishCv(acc: CvAccum, cal: Calendar) {
  const frames: CvHeatFrame[] = [];
  const N = CV_MINUTES / COARSE_BUCKET;
  const weights = cellWeights();
  const build = (kind: "today" | "typical", occ: (z: ZoneId, k: number) => number) => {
    for (let k = 0; k < N; k++) {
      const cells = new Uint16Array(FLOOR_COLS * FLOOR_ROWS);
      for (let c = 0; c < cells.length; c++) {
        const z = CELL_ZONE[c];
        if (!z) continue;
        const v = occ(z, k) * 900 * weights.cell[c];
        cells[c] = Math.min(65535, Math.round(v));
      }
      frames.push({ kind, t: CV_START_MIN + k * COARSE_BUCKET, cells });
    }
  };
  const today = acc.zoneDays.get(TODAY_IDX);
  if (today) build("today", (z, k) => today[z][k]);
  const typicalDays: Record<ZoneId, Float64Array>[] = [];
  for (let d = TODAY_IDX - 28; d < TODAY_IDX; d++) {
    const x = acc.zoneDays.get(d);
    if (x) typicalDays.push(x);
  }
  build("typical", (z, k) => typicalDays.reduce((s, x) => s + x[z][k], 0) / Math.max(1, typicalDays.length));
  void cal;
  return { zones: acc.zones, queue: acc.queue, funnel: acc.funnel, flows: acc.flows, heat: frames, health: acc.health };
}

/** Per-cell share of its zone's person-seconds (hot spots + a floor). Sums to 1 within each zone. */
function cellWeights() {
  const raw = new Float64Array(FLOOR_COLS * FLOOR_ROWS);
  const zoneSum = new Map<ZoneId, number>();
  for (let rr = 0; rr < FLOOR_ROWS; rr++)
    for (let c = 0; c < FLOOR_COLS; c++) {
      const i = rr * FLOOR_COLS + c;
      const z = CELL_ZONE[i];
      if (!z) continue;
      let w = 0.25;
      for (const [hx, hy, s] of HOTSPOTS[z] ?? []) {
        const dx = c + 0.5 - hx;
        const dy = rr + 0.5 - hy;
        w += Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
      }
      raw[i] = w;
      zoneSum.set(z, (zoneSum.get(z) ?? 0) + w);
    }
  const cell = new Float64Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    const z = CELL_ZONE[i];
    if (z) cell[i] = raw[i] / zoneSum.get(z)!;
  }
  return { cell };
}
