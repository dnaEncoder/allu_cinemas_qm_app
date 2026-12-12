/* /admin/_kit chart gallery: every §7 primitive, rendered from a `ChartFixtures` object.
   `demoFixtures()` is deterministic synthetic data in the plan's target ranges; the foundation's
   `datasetFixtures(ds)` returns the same shape from the real dataset. */
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import {
  BarChart,
  Bullet,
  Dumbbell,
  FloorPlan,
  FlowDiagram,
  Funnel,
  Heatmap,
  Histogram,
  LineChart,
  MeterList,
  Scatter,
  SegmentedBar,
  SmallMultiples,
  Sparkline,
  StackedBar,
  Timeline,
  correlationTakeaway,
  distributionTakeaway,
  funnelTakeaway,
  gapTakeaway,
  leaderTakeaway,
  leastSquares,
  shareTakeaway,
  trendTakeaway,
  type BarDatum,
  type DumbbellRow,
  type FloorZone,
  type FlowLink,
  type FlowNode,
  type FunnelStage,
  type HeatCell,
  type HistogramBin,
  type LinePoint,
  type ScatterPoint,
  type SegmentPart,
  type StackDatum,
  type StackSeries,
  type TimelineSpan,
} from "../charts";
import { clock, count, dateShort, dec2, hourLabel, inr, inrCompact, mss, pct, weekdayShort } from "../metrics/format";

/* ------------------------------------------------------------------ */
/* Fixture shape                                                      */
/* ------------------------------------------------------------------ */

export interface ChartFixtures {
  /** Label of the current range, e.g. "Last 28 days". */
  rangeLabel: string;
  /** Label of the compare range, e.g. "13 Oct – 9 Nov". */
  compareLabel: string;
  /** Daily net sales (₹) for the range; t = local midnight ms. */
  salesDaily: LinePoint[];
  /** Compare-period daily net sales aligned to salesDaily's t. */
  salesCompare: LinePoint[];
  /** Film openings, promo starts, incidents inside the range. */
  salesAnnotations: { t: number; label: string; kind?: string }[];
  /** Queue length through one day (5-min buckets): mean, p90 band, interval windows to shade. */
  queueDay: LinePoint[];
  queueBand: { t: number; lo: number | null; hi: number | null }[];
  intervalShades: { from: number; to: number; label?: string }[];
  /** Two direct-labelled lines (points issued vs redeemed per week). */
  pointsWeekly: { key: string; label: string; points: LinePoint[] }[];
  /** Net sales per day stacked by channel (series keys are ChannelIds). */
  channelDaily: StackDatum[];
  channelSeries: StackSeries[];
  /** Tall segmented bar parts by channel (keys are ChannelIds). */
  channelMix: SegmentPart[];
  /** Ordered parts (tiers), drawn with the ordinal ramp. */
  tierMix: SegmentPart[];
  /** Net sales by category with compare. */
  categories: BarDatum[];
  /** Per-category daily net sales for small multiples. */
  categoryTrends: { key: string; title: string; points: LinePoint[]; compare: LinePoint[] }[];
  /** One point per show: x = queue wait p90 (minutes), y = SPH (₹), size = admits, colorKey = movieId. */
  showsScatter: ScatterPoint[];
  movieLabels: Record<string, string>;
  /** Menu-engineering matrix: x = popularity index, y = margin per unit (₹), size = contribution (₹). */
  menuMatrix: ScatterPoint[];
  menuQuadrants: { x: number; y: number };
  /** Hour × weekday net sales (₹ per hour, mean). */
  hourWeekday: { rows: { key: string; label: string }[]; cols: { key: string; label: string }[]; cells: HeatCell[] };
  /** Screen × day served-before-interval-ends (fraction) with the target as the diverging midpoint. */
  serviceGrid: { rows: { key: string; label: string }[]; cols: { key: string; label: string }[]; cells: HeatCell[]; target: number };
  appFunnel: FunnelStage[];
  concessionFunnel: FunnelStage[];
  concessionBranch: { afterKey: string; label: string; value: number };
  flow: { columns: FlowNode[][]; links: FlowLink[] };
  timeline: { lanes: { key: string; label: string }[]; spans: TimelineSpan[]; domain: [number, number]; now: number };
  floor: { zones: FloorZone[]; cols: number; rows: number; heat: number[]; walls: string; occupancy: Record<string, number> };
  basket: HistogramBin[];
  basketMarkers: { x: number; label: string }[];
  /** Target prep → actual p50 prep (ms) per item. */
  prepDumbbell: DumbbellRow[];
  /** Food cost % per item against its category target (fractions). */
  foodCost: { key: string; label: string; value: number; limit: number }[];
  bullets: { key: string; label: string; value: number; target: number; compare: number; unit: "inr" | "pct"; direction: "up" | "down" }[];
  sparks: { key: string; label: string; value: string; points: number[] }[];
  /** Three stacked panels sharing an x axis: orders placed, open orders, CV queue length (per 15 min today). */
  loadPanels: { key: string; title: string; points: LinePoint[] }[];
}

/* ------------------------------------------------------------------ */
/* Deterministic demo fixtures                                        */
/* ------------------------------------------------------------------ */

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WD_FACTOR = [1.45, 0.85, 0.8, 0.9, 0.95, 1.25, 1.55]; // Sun..Sat
const MOVIES = [
  { id: "kalki-2898-ad", title: "Kalki 2898 AD", screen: 1, runtime: 177, times: ["12:15", "16:00", "19:30", "22:45"] },
  { id: "devara-part-1", title: "Devara Part 1", screen: 2, runtime: 168, times: ["13:30", "17:00", "20:15"] },
  { id: "inside-out-2", title: "Inside Out 2", screen: 3, runtime: 96, times: ["10:30", "13:15", "19:00"] },
  { id: "the-garfield-movie", title: "The Garfield Movie", screen: 4, runtime: 101, times: ["11:00", "14:45", "18:45"] },
];

const ZONES: FloorZone[] = [
  { id: "counter_pickup", label: "Counter", path: "M1 2H5V15H1Z", labelAt: [3, 8.5] },
  { id: "concession_queue", label: "Queue", path: "M5 3H11V15H5Z", labelAt: [8, 9] },
  { id: "corridor_a", label: "Screens 1–2", path: "M11 1H21.5V5H11Z", labelAt: [16.25, 3] },
  { id: "corridor_b", label: "Screens 3–4", path: "M21.5 1H32V5H21.5Z", labelAt: [26.75, 3] },
  { id: "lobby", label: "Lobby", path: "M11 5H32V16H11Z", labelAt: [21.5, 10.5] },
  { id: "lounge", label: "Lounge", path: "M32 5H39V15H32Z", labelAt: [35.5, 10] },
  { id: "washrooms", label: "Washrooms", path: "M32 15H39V21H32Z", labelAt: [35.5, 18] },
  { id: "ticket_check", label: "Ticket check", path: "M15 16H28V19.5H15Z", labelAt: [21.5, 17.75] },
  { id: "entrance", label: "Entrance", path: "M18 19.5H25V23H18Z", labelAt: [21.5, 21.25] },
];
const WALLS = "M1 2H5V3H11V1H32V5H39V21H32V16H28V19.5H25V23H18V19.5H15V16H11V15H1Z";

function at(day: Date, hhmm: string, addMin = 0): number {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(day);
  d.setHours(h, m + addMin, 0, 0);
  return d.getTime();
}

// KitPage imports the fixtures from this module; fast refresh falls back to a full reload here.
// eslint-disable-next-line react-refresh/only-export-components
export function demoFixtures(): ChartFixtures {
  const rnd = mulberry32(20261211);
  const noise = (amp: number) => 1 + (rnd() * 2 - 1) * amp;
  const today = new Date(2026, 11, 11);
  const dayT = (offset: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset).getTime();

  // Daily sales, 28 days, weekday rhythm + gentle rise.
  const salesDaily: LinePoint[] = [];
  const salesCompare: LinePoint[] = [];
  for (let i = 0; i < 28; i++) {
    const t = dayT(i - 27);
    const wd = new Date(t).getDay();
    salesDaily.push({ t, v: Math.round(108_000 * WD_FACTOR[wd] * (1 + i * 0.004) * noise(0.06)) });
    salesCompare.push({ t, v: Math.round(101_000 * WD_FACTOR[wd] * noise(0.07)) });
  }
  const salesAnnotations = [
    { t: dayT(-24), label: "Kalki 2898 AD opens", kind: "opening" },
    { t: dayT(-13), label: "Short-staffed Saturday", kind: "incident" },
    { t: dayT(-5), label: "INTERVAL50 relisted", kind: "promo-start" },
  ];

  // Interval windows today.
  const intervals: { from: number; to: number; label: string; screen: number }[] = [];
  const intervalOffset = (rt: number) => Math.round((rt * 0.52) / 5) * 5;
  for (const m of MOVIES)
    for (const tm of m.times) {
      const s = at(today, tm);
      const a = s + intervalOffset(m.runtime) * 60_000;
      intervals.push({ from: a, to: a + 15 * 60_000, label: `S${m.screen}`, screen: m.screen });
    }
  intervals.sort((a, b) => a.from - b.from);

  // Queue through the day, 5-min buckets 10:00 → 01:00.
  const queueDay: LinePoint[] = [];
  const queueBand: { t: number; lo: number | null; hi: number | null }[] = [];
  const startDay = at(today, "10:00");
  for (let k = 0; k <= 180; k++) {
    const t = startDay + k * 5 * 60_000;
    let v = 0.8;
    for (const iv of intervals) {
      const dt = (t - (iv.from + 3 * 60_000)) / 60_000;
      v += (iv.screen <= 2 ? 11 : 7) * Math.exp(-(dt * dt) / 30);
    }
    for (const m of MOVIES)
      for (const tm of m.times) {
        const dt = (t - (at(today, tm) - 14 * 60_000)) / 60_000;
        v += 4 * Math.exp(-(dt * dt) / 60);
      }
    v = Math.max(0, v * noise(0.12));
    const isFuture = t > at(today, "19:42");
    queueDay.push({ t, v: isFuture ? null : Number(v.toFixed(1)) });
    queueBand.push({ t, lo: isFuture ? null : Number((v * 0.7).toFixed(1)), hi: isFuture ? null : Number((v * 1.45 + 1).toFixed(1)) });
  }

  // Points issued vs redeemed, 13 weeks.
  const pointsWeekly = [
    { key: "issued", label: "Points issued", points: [] as LinePoint[] },
    { key: "redeemed", label: "Points redeemed", points: [] as LinePoint[] },
  ];
  for (let w = 0; w < 13; w++) {
    const t = dayT(-7 * (12 - w) - 3);
    pointsWeekly[0].points.push({ t, v: Math.round((38_000 + w * 900) * noise(0.06)) });
    pointsWeekly[1].points.push({ t, v: Math.round((24_000 + w * 1_100) * noise(0.1)) });
  }

  // Channel stacks, last 14 days. App share rises.
  const channelSeries: StackSeries[] = [
    { key: "app-seat", label: "App · seat delivery" },
    { key: "app-pickup", label: "App · pickup" },
    { key: "walkup", label: "Walk-up" },
  ];
  const channelDaily: StackDatum[] = salesDaily.slice(-14).map((p, i) => {
    const total = p.v ?? 0;
    const app = 0.44 + i * 0.003;
    return {
      key: String(p.t),
      label: dateShort(p.t),
      segments: [
        { seriesKey: "app-seat", value: Math.round(total * app * 0.47) },
        { seriesKey: "app-pickup", value: Math.round(total * app * 0.53) },
        { seriesKey: "walkup", value: Math.round(total * (1 - app)) },
      ],
      compareTotal: salesCompare[14 + i].v,
    };
  });
  const totalSales = salesDaily.reduce((a, b) => a + (b.v ?? 0), 0);
  const channelMix: SegmentPart[] = [
    { key: "app-seat", label: "App · seat delivery", value: Math.round(totalSales * 0.212) },
    { key: "app-pickup", label: "App · pickup", value: Math.round(totalSales * 0.241) },
    { key: "walkup", label: "Walk-up", value: Math.round(totalSales * 0.547) },
  ];
  const tierMix: SegmentPart[] = [
    { key: "blue", label: "Blue", value: 2310 },
    { key: "gold", label: "Gold", value: 1050 },
    { key: "grandeur", label: "Grandeur", value: 540 },
    { key: "legacy", label: "Legacy", value: 300 },
  ];

  const catShares: [string, string, number][] = [
    ["combos", "Combos", 0.39],
    ["popcorn", "Popcorn", 0.22],
    ["snacks", "Nachos & Snacks", 0.17],
    ["beverages", "Beverages", 0.15],
    ["desserts", "Desserts", 0.07],
  ];
  const categories: BarDatum[] = catShares.map(([key, label, sh]) => ({ key, label, value: Math.round(totalSales * sh), compare: Math.round(totalSales * sh * noise(0.08) * 0.94) }));
  const categoryTrends = catShares.map(([key, title, sh]) => ({
    key,
    title,
    points: salesDaily.map((p) => ({ t: p.t, v: p.v == null ? null : Math.round(p.v * sh * noise(0.08)) })),
    compare: salesCompare.map((p) => ({ t: p.t, v: p.v == null ? null : Math.round(p.v * sh * noise(0.08) * 0.95) })),
  }));

  // Show scatter.
  const showsScatter: ScatterPoint[] = [];
  const movieLabels: Record<string, string> = { "kalki-2898-ad": "Kalki 2898 AD", "devara-part-1": "Devara Part 1", "inside-out-2": "Inside Out 2", "the-garfield-movie": "The Garfield Movie" };
  const movieEffect: Record<string, number> = { "kalki-2898-ad": 6, "devara-part-1": 2, "inside-out-2": 12, "the-garfield-movie": 8 };
  for (let i = 0; i < 124; i++) {
    const m = MOVIES[Math.floor(rnd() * 4)];
    const x = 2 + rnd() * 9 + (m.screen <= 2 ? 1.2 : 0);
    const y = 112 - 2.1 * (x - 6) + movieEffect[m.id] - 6 + (rnd() * 2 - 1) * 16;
    const day = -Math.floor(rnd() * 28);
    showsScatter.push({
      id: `s${i}`,
      label: `${m.title} · ${dateShort(dayT(day))} ${clock(at(today, m.times[i % m.times.length]))}`,
      x: Number(x.toFixed(2)),
      y: Math.round(y),
      size: Math.round(40 + rnd() * (m.screen === 1 ? 200 : 120)),
      colorKey: m.id,
    });
  }

  // Menu matrix (18 real items).
  const items: [string, string, number, number][] = [
    ["classic-popcorn-combo", "Classic Popcorn Combo", 2.4, 212],
    ["interval-combo-for-2", "Interval Combo for 2", 1.3, 455],
    ["cheese-popcorn-combo", "Cheese Popcorn Combo", 0.9, 214],
    ["nachos-combo", "Nachos Combo", 1.1, 222],
    ["salted-popcorn", "Salted Popcorn", 1.6, 162],
    ["caramel-popcorn", "Caramel Popcorn", 1.7, 191],
    ["peri-peri-popcorn", "Peri-Peri Popcorn", 0.55, 180],
    ["loaded-cheese-fries", "Loaded Cheese Fries", 1.4, 124],
    ["veg-puff", "Veg Puff", 0.8, 59],
    ["chicken-puff", "Chicken Puff", 0.62, 73],
    ["chicken-nuggets", "Chicken Nuggets", 0.75, 151],
    ["chicken-hot-dog", "Chicken Hot Dog", 0.2, 156],
    ["coke", "Coke", 1.9, 115],
    ["cold-coffee", "Cold Coffee", 0.68, 140],
    ["fresh-lime-soda", "Fresh Lime Soda", 0.5, 108],
    ["bottled-water", "Bottled Water", 0.9, 31],
    ["brownie-sundae", "Brownie Sundae", 0.85, 143],
    ["kulfi-stick", "Malai Kulfi", 0.45, 76],
  ];
  const menuMatrix: ScatterPoint[] = items.map(([id, label, pop, margin]) => ({ id, label, x: pop, y: margin, size: Math.round(pop * margin * 1400) }));
  const wAvg = items.reduce((a, b) => a + b[2] * b[3], 0) / items.reduce((a, b) => a + b[2], 0);

  // Hour × weekday heatmap.
  const hours = Array.from({ length: 15 }, (_, i) => 10 + i);
  const wdOrder = [1, 2, 3, 4, 5, 6, 0];
  const hourCurve = (h: number) => 0.3 + 0.9 * Math.exp(-((h - 13.5) ** 2) / 3) + 1.1 * Math.exp(-((h - 18) ** 2) / 2) + 1.6 * Math.exp(-((h - 20.8) ** 2) / 2.5) + 0.6 * Math.exp(-((h - 23.5) ** 2) / 1.5);
  const hourWeekday = {
    rows: wdOrder.map((w) => ({ key: String(w), label: weekdayShort(w) })),
    cols: hours.map((h) => ({ key: String(h), label: hourLabel(h).replace(" ", "") })),
    cells: wdOrder.flatMap((w) => hours.map((h) => ({ row: String(w), col: String(h), value: Math.round(3_800 * WD_FACTOR[w] * hourCurve(h) * noise(0.08)) }))),
  };

  const serviceGrid = {
    rows: MOVIES.map((m) => ({ key: String(m.screen), label: `Screen ${m.screen}` })).sort((a, b) => Number(a.key) - Number(b.key)),
    cols: Array.from({ length: 14 }, (_, i) => ({ key: String(i), label: dateShort(dayT(i - 13)) })),
    cells: [1, 2, 3, 4].flatMap((s) =>
      Array.from({ length: 14 }, (_, i) => {
        const wd = new Date(dayT(i - 13)).getDay();
        const base = 0.955 - (wd === 6 || wd === 0 ? 0.03 : 0) - (s <= 2 ? 0.012 : 0);
        return { row: String(s), col: String(i), value: i === 6 && s === 2 ? null : Math.min(1, base + (rnd() * 2 - 1) * 0.025) };
      }),
    ),
    target: 0.95,
  };

  const appFunnel: FunnelStage[] = [
    { key: "admits", label: "Admits", value: 31_840, source: ["BO"] },
    { key: "opened", label: "Opened the app", value: 13_370, compare: 12_410, source: ["APP"] },
    { key: "menu", label: "Viewed menu", value: 11_520, compare: 10_880, source: ["APP"] },
    { key: "cart", label: "Added to cart", value: 7_130, compare: 6_920, source: ["APP"] },
    { key: "payment", label: "Reached payment", value: 5_140, compare: 4_960, source: ["APP"] },
    { key: "paid", label: "Paid", value: 4_610, compare: 4_380, source: ["APP"] },
  ];
  const concessionFunnel: FunnelStage[] = [
    { key: "passed", label: "Passed frontage", value: 24_100, source: ["CV"] },
    { key: "approached", label: "Approached", value: 11_800, source: ["CV"] },
    { key: "joined", label: "Joined queue", value: 8_420, source: ["CV"] },
    { key: "reached", label: "Reached counter", value: 7_650, source: ["CV"] },
    { key: "purchased", label: "Purchased (walk-up)", value: 7_120, source: ["CTR"] },
  ];

  const flow = {
    columns: [
      [{ key: "ticket_check", label: "Ticket check" }],
      [
        { key: "concession", label: "Concession" },
        { key: "lounge", label: "Lounge" },
        { key: "washrooms", label: "Washrooms" },
        { key: "straight", label: "Straight to screen" },
      ],
      [
        { key: "corridor", label: "Screen corridor" },
        { key: "exit", label: "Exit" },
      ],
    ],
    links: [
      { from: "ticket_check", to: "concession", value: 11_800 },
      { from: "ticket_check", to: "lounge", value: 4_300 },
      { from: "ticket_check", to: "washrooms", value: 3_100 },
      { from: "ticket_check", to: "straight", value: 12_900 },
      { from: "concession", to: "corridor", value: 11_300 },
      { from: "concession", to: "exit", value: 500 },
      { from: "lounge", to: "corridor", value: 4_150 },
      { from: "lounge", to: "exit", value: 150 },
      { from: "washrooms", to: "corridor", value: 3_050 },
      { from: "washrooms", to: "exit", value: 50 },
      { from: "straight", to: "corridor", value: 12_900 },
    ],
  };

  const nowT = at(today, "19:42");
  const spans: TimelineSpan[] = [];
  for (const m of MOVIES)
    for (const tm of m.times) {
      const s = at(today, tm);
      const iv = s + intervalOffset(m.runtime) * 60_000;
      const end = s + (m.runtime + 15) * 60_000;
      spans.push({
        id: `${m.screen}-${tm}`,
        lane: String(m.screen),
        from: s,
        to: end,
        label: m.title,
        slot: m.screen,
        notch: { from: iv, to: iv + 15 * 60_000 },
        lead: { from: iv - 10 * 60_000, to: iv },
        faded: end < nowT,
        edited: m.screen === 4 && tm === "18:45",
        meta: `${count(Math.round(60 + rnd() * 160))} admits`,
      });
    }
  const timeline = {
    lanes: [1, 2, 3, 4].map((s) => ({ key: String(s), label: `Screen ${s}` })),
    spans,
    domain: [at(today, "10:00"), at(today, "25:30")] as [number, number],
    now: nowT,
  };

  // Floor heat.
  const fcols = 40;
  const frows = 24;
  const heat = new Array(fcols * frows).fill(0);
  const blobs: [number, number, number, number][] = [
    [3, 8, 1, 2.5],
    [8, 9, 1.4, 3.2],
    [9, 13, 0.8, 2.2],
    [21.5, 10, 0.55, 5],
    [17, 8, 0.4, 3],
    [21.5, 17.7, 0.7, 2.6],
    [21.5, 21.3, 0.5, 2],
    [35.5, 9, 0.45, 2.8],
    [35.5, 18, 0.35, 2],
    [16, 3, 0.4, 2.5],
    [27, 3, 0.3, 2.5],
  ];
  for (let r = 0; r < frows; r++)
    for (let c = 0; c < fcols; c++) {
      let v = 0;
      for (const [bx, by, amp, sd] of blobs) v += amp * Math.exp(-((c + 0.5 - bx) ** 2 + (r + 0.5 - by) ** 2) / (2 * sd * sd));
      heat[r * fcols + c] = Math.round(v * 1000 * noise(0.1));
    }
  const floor = {
    zones: ZONES,
    cols: fcols,
    rows: frows,
    heat,
    walls: WALLS,
    occupancy: { counter_pickup: 9.2, concession_queue: 14.6, corridor_a: 6.1, corridor_b: 4.3, lobby: 38.5, lounge: 11.8, washrooms: 5.2, ticket_check: 12.4, entrance: 7.7 },
  };

  // Basket histogram with stretch above the minimums.
  const basket: HistogramBin[] = [];
  for (let b = 0; b < 20; b++) {
    const from = b * 50;
    const mid = from + 25;
    const lg = Math.exp(-((Math.log(mid) - Math.log(400)) ** 2) / (2 * 0.38 ** 2));
    const stretch = (from === 350 ? 0.35 : 0) + (from === 500 ? 0.18 : 0);
    basket.push({ from, to: from + 50, count: Math.round((lg + stretch) * 1_800 * noise(0.05)) });
  }
  const basketMarkers = [
    { x: 349, label: "INTERVAL50 min ₹349" },
    { x: 499, label: "FIRSTSHOW min ₹499" },
  ];

  const MIN = 60_000;
  const prepDumbbell: DumbbellRow[] = [
    ["loaded-cheese-fries", "Loaded Cheese Fries", 5, 7.2],
    ["chicken-nuggets", "Chicken Nuggets", 6, 6.9],
    ["classic-popcorn-combo", "Classic Popcorn Combo", 6, 6.6],
    ["nachos-combo", "Nachos Combo", 7, 7.3],
    ["cold-coffee", "Cold Coffee", 4, 4.5],
    ["brownie-sundae", "Brownie Sundae", 3, 3.3],
    ["caramel-popcorn", "Caramel Popcorn", 3, 2.8],
    ["coke", "Coke", 1, 1.2],
  ].map(([key, label, a, b]) => ({ key: key as string, label: label as string, a: (a as number) * MIN, b: (b as number) * MIN }));

  const foodCost = [
    { key: "loaded-cheese-fries", label: "Loaded Cheese Fries", value: 0.412, limit: 0.35 },
    { key: "chicken-hot-dog", label: "Chicken Hot Dog", value: 0.4, limit: 0.35 },
    { key: "brownie-sundae", label: "Brownie Sundae", value: 0.338, limit: 0.32 },
    { key: "chicken-nuggets", label: "Chicken Nuggets", value: 0.334, limit: 0.35 },
    { key: "classic-popcorn-combo", label: "Classic Popcorn Combo", value: 0.226, limit: 0.3 },
    { key: "cold-coffee", label: "Cold Coffee", value: 0.221, limit: 0.24 },
    { key: "caramel-popcorn", label: "Caramel Popcorn", value: 0.171, limit: 0.2 },
  ];

  const bullets: ChartFixtures["bullets"] = [
    { key: "sales", label: "Net sales vs target", value: 3_480_000, target: 3_720_000, compare: 3_280_000, unit: "inr", direction: "up" },
    { key: "sii", label: "Served before interval ends", value: 0.934, target: 0.95, compare: 0.928, unit: "pct", direction: "up" },
    { key: "labour", label: "Labour cost %", value: 0.172, target: 0.16, compare: 0.165, unit: "pct", direction: "down" },
  ];

  const sparks = [
    { key: "net", label: "Net sales", value: inrCompact(totalSales), points: salesDaily.map((p) => p.v ?? 0) },
    { key: "sph", label: "Spend per head", value: "₹108", points: salesDaily.map((p, i) => 98 + i * 0.35 + ((p.v ?? 0) % 7)) },
    { key: "sii", label: "Served in interval", value: "93.4%", points: salesDaily.map((_, i) => 0.92 + ((i * 37) % 9) / 300) },
  ];

  const loadPanels: ChartFixtures["loadPanels"] = [
    { key: "placed", title: "Orders placed", points: [] },
    { key: "open", title: "Open orders", points: [] },
    { key: "queue", title: "Queue length (CV preview)", points: [] },
  ];
  for (let k = 0; k <= 60; k++) {
    const t = startDay + k * 15 * 60_000;
    let placed = 2;
    for (const iv of intervals) {
      const dt = (t - iv.from) / 60_000;
      placed += (iv.screen <= 2 ? 22 : 14) * Math.exp(-(dt * dt) / 120);
    }
    placed *= noise(0.1);
    const future = t > nowT;
    loadPanels[0].points.push({ t, v: future ? null : Math.round(placed) });
    loadPanels[1].points.push({ t, v: future ? null : Math.round(placed * 0.62 * noise(0.1)) });
    loadPanels[2].points.push({ t, v: future ? null : Number((placed * 0.33 * noise(0.15)).toFixed(1)) });
  }

  return {
    rangeLabel: "Last 28 days",
    compareLabel: `${dateShort(dayT(-55))} – ${dateShort(dayT(-28))}`,
    salesDaily,
    salesCompare,
    salesAnnotations,
    queueDay,
    queueBand,
    intervalShades: intervals.map((iv) => ({ from: iv.from, to: iv.to, label: iv.label })),
    pointsWeekly,
    channelDaily,
    channelSeries,
    channelMix,
    tierMix,
    categories,
    categoryTrends,
    showsScatter,
    movieLabels,
    menuMatrix,
    menuQuadrants: { x: 0.7, y: Math.round(wAvg) },
    hourWeekday,
    serviceGrid,
    appFunnel,
    concessionFunnel,
    concessionBranch: { afterKey: "approached", label: "Skipped the queue: app pickup", value: 2_310 },
    flow,
    timeline,
    floor,
    basket,
    basketMarkers,
    prepDumbbell,
    foodCost,
    bullets,
    sparks,
    loadPanels,
  };
}

/* ------------------------------------------------------------------ */
/* Gallery                                                            */
/* ------------------------------------------------------------------ */

function GalleryCard({ title, takeaway, span = 6, children, note }: { title: string; takeaway: string; span?: 4 | 5 | 6 | 7 | 8 | 12; children: (tableView: boolean) => ReactNode; note?: string }) {
  const [table, setTable] = useState(false);
  const spanClass = { 4: "col-span-4", 5: "col-span-5", 6: "col-span-6", 7: "col-span-7", 8: "col-span-8", 12: "col-span-12" }[span];
  return (
    <section className={cn("min-w-0 rounded-md border border-hairline bg-surface p-5 shadow-raised", spanClass)}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-headline text-fg">{title}</h3>
          <p className="mt-0.5 text-label text-fg-2">{takeaway}</p>
        </div>
        <button
          type="button"
          onClick={() => setTable((v) => !v)}
          aria-pressed={table}
          className="h-8 shrink-0 rounded-full bg-tonal px-3 text-label text-fg transition-colors duration-(--dur-quick) hover:bg-tonal-strong"
        >
          {table ? "Chart" : "Table"}
        </button>
      </header>
      {children(table)}
      {note && <p className="mt-2 text-caption text-fg-3">{note}</p>}
    </section>
  );
}

const pct1 = (v: number) => pct(v, 1);

export function ChartGallery({ fx }: { fx: ChartFixtures }) {
  const [zone, setZone] = useState<string | null>(null);
  const [floorMode, setFloorMode] = useState<"heat" | "occupancy">("heat");
  const [brushed, setBrushed] = useState<string[]>([]);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);

  const fit = leastSquares(
    fx.showsScatter.map((p) => p.x),
    fx.showsScatter.map((p) => p.y),
  );
  const brushedPts = fx.showsScatter.filter((p) => brushed.includes(p.id));
  const restPts = fx.showsScatter.filter((p) => !brushed.includes(p.id));
  const meanY = (ps: ScatterPoint[]) => (ps.length ? ps.reduce((a, b) => a + b.y, 0) / ps.length : 0);
  const peakQueue = fx.queueDay.reduce((a, b) => ((b.v ?? -1) > (a.v ?? -1) ? b : a), fx.queueDay[0]);
  const ordersByChannel = fx.channelMix.map((p) => ({ label: p.label, value: p.value }));
  const overTarget = fx.foodCost.filter((f) => f.value > f.limit);
  const intervalWorst = fx.serviceGrid.cells.reduce((a, b) => ((b.value ?? 1) < (a.value ?? 1) ? b : a), fx.serviceGrid.cells[0]);
  const flowTotal = fx.flow.links.filter((l) => l.from === "ticket_check").reduce((a, b) => a + b.value, 0);
  const concession = fx.flow.links.find((l) => l.to === "concession")?.value ?? 0;
  const issuedTotal = fx.pointsWeekly[0].points.reduce((a, b) => a + (b.v ?? 0), 0);
  const redeemedTotal = fx.pointsWeekly[1].points.reduce((a, b) => a + (b.v ?? 0), 0);

  return (
    <div className="space-y-6" data-chart-gallery>
      <div className="grid grid-cols-12 gap-6">
        <GalleryCard
          title="Net sales"
          span={8}
          takeaway={trendTakeaway({ points: fx.salesDaily, compare: fx.salesCompare, periodLabel: "the previous 28 days" })}
          note="LineChart: ghost compare, annotations, area. Shift-drag to brush a range."
        >
          {(t) => (
            <LineChart
              tableView={t}
              height={260}
              area
              series={[
                { key: "net", label: "Net sales", points: fx.salesDaily },
                { key: "cmp", label: "Previous period", points: fx.salesCompare, ghost: true },
              ]}
              compareLabel={fx.compareLabel}
              annotations={fx.salesAnnotations}
              yFormat={inrCompact}
              legend={false}
              onBrush={() => undefined}
              ariaLabel="Net sales per day, last 28 days, with the previous period"
            />
          )}
        </GalleryCard>
        <div className="col-span-4 grid gap-6">
          <GalleryCard title="Sparklines and bullets" span={12} takeaway="Tile marks sit off the well, so they use slot 1 only">
            {() => (
              <div className="space-y-4">
                {fx.sparks.map((s) => (
                  <div key={s.key} className="flex items-center gap-4">
                    <div className="w-36 shrink-0">
                      <p className="text-label text-fg-2">{s.label}</p>
                      <p className="adm-figure-sm text-fg">{s.value}</p>
                    </div>
                    <Sparkline points={s.points} height={28} hover format={(v) => (v < 2 ? pct1(v) : inrCompact(v))} />
                  </div>
                ))}
                {fx.bullets.map((b) => (
                  <div key={b.key}>
                    <div className="mb-1 flex justify-between text-label">
                      <span className="text-fg-2">{b.label}</span>
                      <span className="tnum text-fg">{b.unit === "inr" ? inrCompact(b.value) : pct1(b.value)}</span>
                    </div>
                    <Bullet value={b.value} target={b.target} compare={b.compare} direction={b.direction} format={b.unit === "inr" ? inrCompact : pct1} label={b.label} max={b.unit === "pct" && b.direction === "up" ? 1 : undefined} />
                  </div>
                ))}
              </div>
            )}
          </GalleryCard>
        </div>

        <GalleryCard
          title="Queue through the day"
          span={7}
          takeaway={`Peaks at ${peakQueue.v?.toFixed(0)} people around ${clock(peakQueue.t)}; every rise lines up with an interval window`}
          note="LineChart: single series with p90 band and shaded interval windows. Simulated CV preview."
        >
          {(t) => (
            <LineChart
              tableView={t}
              height={240}
              series={[{ key: "q", label: "Queue length", points: fx.queueDay }]}
              band={fx.queueBand}
              shade={fx.intervalShades}
              yFormat={(v) => v.toFixed(0)}
              x="time"
              ariaLabel="Concession queue length through the day"
            />
          )}
        </GalleryCard>
        <GalleryCard
          title="Loyalty economy"
          span={5}
          takeaway={`${count(redeemedTotal)} of ${count(issuedTotal)} points redeemed (${pct(redeemedTotal / issuedTotal, 0)}); redemptions are catching up`}
          note="LineChart: two series with collision-aware end labels in place of a legend."
        >
          {(t) => (
            <LineChart
              tableView={t}
              height={240}
              endLabels
              series={fx.pointsWeekly.map((s, i) => ({ ...s, color: i === 0 ? "var(--viz-1)" : "var(--viz-2)" }))}
              yFormat={(v) => count(v)}
              yTickFormat={(v) => inrCompact(v).replace("₹", "")}
              zero
              ariaLabel="Points issued and redeemed per week"
            />
          )}
        </GalleryCard>

        <GalleryCard title="Sales by channel" span={8} takeaway={shareTakeaway(ordersByChannel)} note="StackedBar: navy marks the guest app, gold marks the counter. Legend click isolates.">
          {(t) => <StackedBar tableView={t} data={fx.channelDaily} series={fx.channelSeries} dimension="channel" valueFormat={inrCompact} height={270} />}
        </GalleryCard>
        <GalleryCard title="Channel mix" span={4} takeaway={shareTakeaway(ordersByChannel)} note="SegmentedBar tall + thin; tiers use the ordinal ramp.">
          {(t) => (
            <div className="space-y-5">
              <SegmentedBar tableView={t} parts={fx.channelMix} variant="tall" dimension="channel" format={inrCompact} />
              {!t && (
                <>
                  <SegmentedBar parts={fx.channelMix} variant="thin" dimension="channel" format={inrCompact} />
                  <div>
                    <p className="mb-1 text-label text-fg-2">Active guests by tier</p>
                    <SegmentedBar parts={fx.tierMix} variant="tall" ordinal format={count} />
                  </div>
                </>
              )}
            </div>
          )}
        </GalleryCard>

        <GalleryCard title="Categories" span={5} takeaway={leaderTakeaway(fx.categories, inrCompact, "net sales")} note="BarChart horizontal: one hue, compare ticks, click to select.">
          {(t) => <BarChart tableView={t} data={fx.categories} valueFormat={inrCompact} sort="desc" onSelect={setSelectedCat} selectedKey={selectedCat} valueLabel="Net sales" compareLabel="Previous 28 days" />}
        </GalleryCard>
        <GalleryCard title="Category trends" span={7} takeaway="Five categories exceed the 4-slot cap, so they facet into small multiples on one scale" note="SmallMultiples: shared y, synced crosshair.">
          {(t) =>
            t ? (
              <BarChart tableView data={fx.categories} valueFormat={inrCompact} />
            ) : (
              <SmallMultiples
                columns={3}
                sharedY
                syncCrosshair
                panelHeight={110}
                caption="Net sales per day, same scale in every panel"
                panels={fx.categoryTrends.map((c) => ({
                  key: c.key,
                  title: c.title,
                  extent: [0, Math.max(...c.points.map((p) => p.v ?? 0), ...c.compare.map((p) => p.v ?? 0))],
                  figure: inrCompact(c.points.reduce((a, b) => a + (b.v ?? 0), 0)),
                  render: (size, sh) => (
                    <LineChart
                      height={size.height}
                      series={[
                        { key: c.key, label: c.title, points: c.points },
                        { key: `${c.key}-cmp`, label: "Previous", points: c.compare, ghost: true },
                      ]}
                      legend={false}
                      yDomain={sh.yDomain}
                      hoverT={sh.hoverT}
                      onHoverT={sh.setHoverT}
                      hideYLabels={!sh.firstColumn}
                      yFormat={inrCompact}
                      well
                    />
                  ),
                }))}
              />
            )
          }
        </GalleryCard>

        <GalleryCard
          title="Shows: SPH against queue wait"
          span={7}
          takeaway={
            brushed.length
              ? `Selected ${brushed.length} shows: SPH ${inr(meanY(brushedPts))} vs ${inr(meanY(restPts))} for the rest`
              : fit
                ? correlationTakeaway({ r: fit.r, n: fit.n, slope: fit.slope, xUnitLabel: "minute of p90 wait", yLabel: "SPH", formatSlope: (v) => `₹${v.toFixed(1)}` })
                : "Not enough shows"
          }
          note="Scatter: bubbles = admits, colour = film (slotFor). Drag to brush; hover is nearest-point."
        >
          {(t) => (
            <Scatter
              tableView={t}
              height={320}
              points={fx.showsScatter}
              colorDimension="movie"
              colorLabels={fx.movieLabels}
              xLabel="Queue wait p90 (min)"
              yLabel="Spend per head"
              xFormat={(v) => `${Number.isInteger(v) ? v : v.toFixed(1)} min`}
              yFormat={(v) => inr(v)}
              sizeLabel="Admits"
              sizeFormat={count}
              trend
              medians
              onBrush={setBrushed}
            />
          )}
        </GalleryCard>
        <GalleryCard
          title="Menu engineering"
          span={5}
          takeaway={`${fx.menuMatrix.filter((p) => p.x >= fx.menuQuadrants.x && p.y >= fx.menuQuadrants.y).length} stars of ${fx.menuMatrix.length} items; labels are placed where they fit, the rest show on hover`}
          note="Scatter with quadrants and direct labels (leader lines)."
        >
          {(t) => (
            <Scatter
              tableView={t}
              height={380}
              points={fx.menuMatrix}
              xLabel="Popularity index"
              yLabel="Margin per unit"
              xFormat={(v) => `${v.toFixed(2)}×`}
              yFormat={(v) => inr(v)}
              sizeLabel="Contribution"
              sizeFormat={inrCompact}
              quadrants={{ x: fx.menuQuadrants.x, y: fx.menuQuadrants.y, labels: ["Puzzles", "Stars", "Dogs", "Plowhorses"] }}
              labelIds={fx.menuMatrix.map((p) => p.id)}
            />
          )}
        </GalleryCard>

        <GalleryCard
          title="When we sell"
          span={7}
          takeaway={(() => {
            const top = fx.hourWeekday.cells.reduce((a, b) => ((b.value ?? 0) > (a.value ?? 0) ? b : a));
            return `Busiest hour: ${fx.hourWeekday.rows.find((r) => r.key === top.row)?.label} ${fx.hourWeekday.cols.find((c) => c.key === top.col)?.label}, ${inrCompact(top.value ?? 0)} an hour on average`;
          })()}
          note="Heatmap, navy sequential, values printed when cells are ≥ 36px."
        >
          {(t) => <Heatmap tableView={t} rows={fx.hourWeekday.rows} cols={fx.hourWeekday.cols} cells={fx.hourWeekday.cells} scale="seq-a" valueFormat={(v) => inrCompact(v).replace("₹", "")} legendLabel="Net sales per hour (₹)" rowHeight={30} onSelect={() => undefined} />}
        </GalleryCard>
        <GalleryCard
          title="Interval service level"
          span={5}
          takeaway={`Worst: Screen ${intervalWorst.row} on ${fx.serviceGrid.cols.find((c) => c.key === intervalWorst.col)?.label} at ${pct1(intervalWorst.value ?? 0)}; target ${pct(fx.serviceGrid.target, 0)}`}
          note="Heatmap, diverging around the target; a hatched cell has no data."
        >
          {(t) => <Heatmap tableView={t} rows={fx.serviceGrid.rows} cols={fx.serviceGrid.cols} cells={fx.serviceGrid.cells} scale="diverging" mid={fx.serviceGrid.target} valueFormat={(v) => pct(v, 0)} legendLabel="Served before interval ends" rowHeight={34} />}
        </GalleryCard>

        <GalleryCard title="App funnel" span={6} takeaway={funnelTakeaway(fx.appFunnel)} note="Funnel: ordinal navy ramp; ghost ticks are the previous period.">
          {(t) => <Funnel tableView={t} stages={fx.appFunnel} onSelect={() => undefined} compareLabel="Previous 28 days" />}
        </GalleryCard>
        <GalleryCard title="Concession funnel" span={6} takeaway={funnelTakeaway(fx.concessionFunnel)} note="Funnel with drop counts and a side branch. CV preview.">
          {(t) => <Funnel tableView={t} stages={fx.concessionFunnel} branch={fx.concessionBranch} dropEmphasis />}
        </GalleryCard>

        <GalleryCard title="Where people go" span={6} takeaway={`${pct(concession / flowTotal, 0)} of guests head to the concession after the ticket check`} note="FlowDiagram: 3 columns, hover isolates a path; table = transition matrix.">
          {(t) => <FlowDiagram tableView={t} height={280} columns={fx.flow.columns} links={fx.flow.links} />}
        </GalleryCard>
        <GalleryCard
          title="Lobby floor plan"
          span={6}
          takeaway={zone ? `${fx.floor.zones.find((z) => z.id === zone)?.label}: ${fx.floor.occupancy[zone]} people on average` : "The queue and counter frontage are the hottest floor; the lounge is under-used"}
          note="FloorPlan: gold sequential heat (seq-b), zone outlines and walls. Click a zone to select it."
        >
          {(t) => (
            <div>
              {!t && (
                <div className="mb-2 flex gap-2">
                  {(["heat", "occupancy"] as const).map((m) => (
                    <button key={m} type="button" aria-pressed={floorMode === m} onClick={() => setFloorMode(m)} className={cn("h-8 rounded-full px-3 text-label", floorMode === m ? "bg-primary text-on-primary" : "bg-tonal text-fg")}>
                      {m === "heat" ? "Heat" : "Occupancy"}
                    </button>
                  ))}
                </div>
              )}
              <FloorPlan
                tableView={t}
                height={340}
                zones={fx.floor.zones}
                cols={fx.floor.cols}
                rows={fx.floor.rows}
                heat={{ cells: fx.floor.heat }}
                walls={fx.floor.walls}
                values={fx.floor.occupancy}
                mode={floorMode}
                activeZone={zone}
                onZone={setZone}
                valueFormat={(v) => v.toFixed(1)}
              />
            </div>
          )}
        </GalleryCard>

        <GalleryCard title="Today's shows" span={12} takeaway={`${fx.timeline.spans.length} shows on 4 screens; Garfield and Inside Out 2 intervals overlap at 7:40 PM`} note="Timeline: interval notches are hoverable and clickable; gold-tinted band = pre-order release lead.">
          {(t) => <Timeline tableView={t} lanes={fx.timeline.lanes} spans={fx.timeline.spans} domain={fx.timeline.domain} now={fx.timeline.now} onNotch={() => undefined} onSpan={() => undefined} />}
        </GalleryCard>

        <GalleryCard title="Load through the day" span={8} takeaway="Orders, open orders and the queue rise together at every interval; one crosshair spans all three" note="SmallMultiples, 1 column, stacked panels sharing x (replaces any dual-axis chart).">
          {(t) =>
            t ? (
              <LineChart tableView series={fx.loadPanels.map((p) => ({ key: p.key, label: p.title, points: p.points }))} yFormat={(v) => v.toFixed(0)} height={200} />
            ) : (
              <SmallMultiples
                columns={1}
                syncCrosshair
                panelHeight={84}
                panels={fx.loadPanels.map((p, i, all) => ({
                  key: p.key,
                  title: p.title,
                  render: (size, sh) => (
                    <LineChart
                      height={size.height + (i === all.length - 1 ? 20 : 0)}
                      series={[{ key: p.key, label: p.title, points: p.points }]}
                      shade={fx.intervalShades.map((s) => ({ from: s.from, to: s.to }))}
                      hoverT={sh.hoverT}
                      onHoverT={sh.setHoverT}
                      hideXLabels={i !== all.length - 1}
                      yFormat={(v) => v.toFixed(0)}
                      zero
                    />
                  ),
                }))}
              />
            )
          }
        </GalleryCard>
        <GalleryCard title="Food cost vs target" span={4} takeaway={`${overTarget.length} items over their category target; Loaded Cheese Fries is furthest over`} note="MeterList: status tone + icon past the limit tick.">
          {(t) => <MeterList tableView={t} direction="down" max={0.5} rows={fx.foodCost.map((f) => ({ ...f, format: pct1, definition: "Food cost ÷ menu price, against the category target" }))} />}
        </GalleryCard>

        <GalleryCard title="Basket size" span={6} takeaway={distributionTakeaway(fx.basket, inr, "baskets") + "; a step just above ₹349 suggests INTERVAL50 pulls baskets up"} note="Histogram with labelled minimum-spend markers.">
          {(t) => <Histogram tableView={t} height={240} bins={fx.basket} markers={fx.basketMarkers} format={(v) => inr(v)} noun="orders" />}
        </GalleryCard>
        <GalleryCard title="Prep time by item" span={6} takeaway={gapTakeaway(fx.prepDumbbell.map((r) => ({ label: r.label, a: r.a ?? 0, b: r.b ?? 0 })), mss)} note="Dumbbell: hollow = target, filled = actual p50 on the orders each item paced.">
          {(t) => <Dumbbell tableView={t} rows={fx.prepDumbbell} aLabel="Target" bLabel="Actual p50" format={mss} sort="delta" direction="down" zero tickStep={60_000} />}
        </GalleryCard>

        <GalleryCard title="Bars, vertical" span={12} takeaway={`Interval sales per minute by screen; Screen 1 leads at ${inr(dec2Num(2140))}/min`} note="BarChart vertical, coloured by entity (screen slots 1–4).">
          {(t) => (
            <BarChart
              tableView={t}
              orientation="v"
              height={220}
              dimension="screen"
              data={[
                { key: "1", label: "Screen 1", value: 2140, compare: 1980 },
                { key: "2", label: "Screen 2", value: 1720, compare: 1760 },
                { key: "3", label: "Screen 3", value: 1310, compare: 1190 },
                { key: "4", label: "Screen 4", value: 1080, compare: 1120, hatch: true, note: "Projection for tonight" },
              ]}
              valueFormat={(v) => inr(v)}
              valueLabel="₹ per interval minute"
            />
          )}
        </GalleryCard>
      </div>
    </div>
  );
}

function dec2Num(v: number): number {
  return Number(dec2(v));
}
