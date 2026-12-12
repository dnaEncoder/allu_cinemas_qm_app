/* datasetFixtures(): the chart gallery's ChartFixtures built from the real dataset through the metric
   layer (the same compute functions the pages use), so /admin/_kit shows realistic data and doubles as
   a check that every primitive renders what the selectors return. */
import { MIN_MS } from "../data/calendar";
import { CATEGORY_IDS, CATEGORY_LABEL, CHANNELS, DAY_PARTS, SCREENS, TIER_IDS, TIER_LABEL, movieShort, movieTitle, screenName } from "../data/entities";
import { FLOOR_COLS, FLOOR_ROWS, WALLS, ZONES } from "../data/floorplan";
import type { ZoneId } from "../data/types";
import { quantile } from "../metrics/acc";
import { intervalQueueWaitP90 } from "../metrics/derived";
import { agg, computeBreakdown, computeGrid, computeMetrics, computeSeries, type AdminData } from "../metrics/hooks";
import * as F from "../metrics/format";
import { metricValue } from "../metrics/registry";
import type { Filters } from "../metrics/types";
import type { ChartFixtures } from "./ChartGallery";

export function datasetFixtures(d: AdminData): ChartFixtures {
  const { ds, ctx } = d;
  const today = ds.today;
  const f28: Filters = { from: today - 27, to: today, screens: [], movies: [], channels: [] };
  const base = { ...d, filters: f28, compare: d.compare ? { ...f28, from: today - 55, to: today - 28, cutMin: ctx.nowMin } : null, grain: "day" as const };

  /* Sales over time with compare and annotations. */
  const sales = computeSeries(base, "net_sales", "day");
  const salesDaily = sales.points;
  const salesCompare = sales.compare ?? sales.points.map((p) => ({ t: p.t, v: null }));
  const salesAnnotations = ds.annotations.filter((a) => a.day >= f28.from && a.day <= today).map((a) => ({ t: ds.dayStart[a.day], label: a.label, kind: a.kind }));

  /* Today's queue (5-min buckets) and interval windows. */
  const queueDay: ChartFixtures["queueDay"] = [];
  const queueBand: ChartFixtures["queueBand"] = [];
  const q0 = ds.index.queueByDayStart[today];
  const q1 = ds.index.queueByDayStart[today + 1];
  for (let i = q0; i < q1; i++) {
    const q = ds.cv.queue[i];
    const t = ds.dayStart[today] + q.t * MIN_MS;
    const future = q.t >= ctx.nowMin;
    queueDay.push({ t, v: future ? null : Number(q.lenMean.toFixed(1)) });
    queueBand.push({ t, lo: future ? null : Math.max(0, Number((q.lenMean * 0.6).toFixed(1))), hi: future ? null : q.lenPeak });
  }
  const intervalShades: ChartFixtures["intervalShades"] = [];
  for (let i = ds.index.showsByDayStart[today]; i < ds.index.showsByDayStart[today + 1]; i++) {
    if (ds.shows[i].cancelled) continue;
    const iv = ctx.intervalOf(i);
    intervalShades.push({ from: iv.start, to: iv.end, label: `S${ds.shows[i].screen}` });
  }

  /* Points issued vs redeemed, weekly over the 91 days. */
  const fAll: Filters = { ...f28, from: 0 };
  const allD = { ...base, filters: fAll, compare: null };
  const issued = computeSeries(allD, "points_issued", "week", { noCompare: true });
  const redeemed = computeSeries(allD, "points_redeemed", "week", { noCompare: true });
  const pointsWeekly = [
    { key: "issued", label: "Points issued", points: issued.points.slice(0, -1) },
    { key: "redeemed", label: "Points redeemed", points: redeemed.points.slice(0, -1) },
  ];

  /* Channel stacks for the last 14 days; mix over 28 days. */
  const f14: Filters = { ...f28, from: today - 13 };
  const byDayCh = agg(ctx, f14, "day", "channel");
  const prevByDay = agg(ctx, { ...f28, from: today - 27, to: today - 14 }, "day");
  const channelSeries = CHANNELS.map((c) => ({ key: c.id, label: c.label }));
  const channelDaily = Array.from({ length: 14 }, (_, k) => {
    const day = today - 13 + k;
    return {
      key: String(day),
      label: F.dateShort(ds.days[day]),
      segments: CHANNELS.map((c) => ({ seriesKey: c.id, value: Math.round(byDayCh.get(`${day}|${c.id}`)?.net ?? 0) })),
      compareTotal: prevByDay.get(String(day - 14)) ? Math.round(prevByDay.get(String(day - 14))!.net) : null,
    };
  });
  const ch28 = computeBreakdown(base, "net_sales", "channel", { noCompare: true });
  const channelMix = CHANNELS.map((c) => ({ key: c.id, label: c.label, value: Math.round(ch28.find((r) => r.key === c.id)?.value ?? 0) }));
  const tiers = agg(ctx, f28, "tier");
  const tierMix = TIER_IDS.map((t) => ({ key: t, label: TIER_LABEL[t], value: tiers.get(t)?.guests?.size ?? 0 }));

  /* Categories with compare and small multiples. */
  const cats = computeBreakdown(base, "net_sales", "category");
  const categories = CATEGORY_IDS.map((c) => {
    const r = cats.find((x) => x.key === c);
    return { key: c, label: CATEGORY_LABEL[c], value: Math.round(r?.value ?? 0), compare: r?.compare != null ? Math.round(r.compare) : undefined };
  });
  const byDayCat = agg(ctx, f28, "day", "category");
  const prevDayCat = agg(ctx, { ...f28, from: today - 55, to: today - 28 }, "day", "category");
  const categoryTrends = CATEGORY_IDS.map((c) => ({
    key: c,
    title: CATEGORY_LABEL[c],
    points: salesDaily.map((p, k) => ({ t: p.t, v: Math.round(byDayCat.get(`${f28.from + k}|${c}`)?.net ?? 0) })),
    compare: salesDaily.map((p, k) => ({ t: p.t, v: Math.round(prevDayCat.get(`${f28.from + k - 28}|${c}`)?.net ?? 0) })),
  }));

  /* One point per show: CV queue wait in its interval vs SPH, sized by admits. */
  const shows = agg(ctx, f28, "show");
  const showsScatter: ChartFixtures["showsScatter"] = [];
  for (const [key, a] of shows) {
    const sh = ds.shows[Number(key)];
    if (sh.day >= today || a.admits < 30) continue;
    const sph = metricValue("sph", a, ctx);
    if (sph == null) continue;
    showsScatter.push({ id: key, label: `${movieShort(sh.movieId)} · ${F.dateShort(ds.days[sh.day])} ${F.clock(sh.startAt)}`, x: 0, y: Math.round(sph), size: a.admits, colorKey: sh.movieId ?? "earlier" });
  }
  // x = p90 queue wait in that show's interval, in minutes, from the CV queue buckets.
  for (const p of showsScatter) {
    const w = intervalQueueWaitP90(ctx, Number(p.id));
    p.x = w != null ? Number((w / MIN_MS).toFixed(1)) : NaN;
  }
  for (let i = showsScatter.length - 1; i >= 0; i--) if (!Number.isFinite(showsScatter[i].x)) showsScatter.splice(i, 1);
  const movieLabels: Record<string, string> = Object.fromEntries([...SCREENS.map((s) => [s.movieId, movieTitle(s.movieId)]), ["earlier", movieTitle(null)]]);

  /* Menu-engineering matrix. */
  const items = agg(ctx, f28, "item");
  const menuMatrix: ChartFixtures["menuMatrix"] = [];
  let wNum = 0;
  let wDen = 0;
  for (const [key, a] of items) {
    const pop = metricValue("popularity_index", a, ctx);
    const margin = metricValue("unit_margin", a, ctx);
    if (pop == null || margin == null) continue;
    menuMatrix.push({ id: key, label: ctx.catalog[a.productIdx]?.product.name ?? key, x: Number(pop.toFixed(2)), y: Math.round(margin), size: Math.round(a.menuValue - a.cogs) });
    wNum += margin * a.units;
    wDen += a.units;
  }

  /* Hour × weekday mean net sales per hour (last 28 days, complete days). */
  const fHw: Filters = { ...f28, to: today - 1 };
  const hw = computeGrid({ ...base, filters: fHw }, "net_sales", "weekday", "hourOfDay");
  const weeks = 4;
  const hourWeekday = {
    rows: hw.rows,
    cols: hw.cols.filter((c) => Number(c.key) >= 10 && Number(c.key) <= 24).map((c) => ({ key: c.key, label: F.hourLabel(Number(c.key)).replace(" ", "") })),
    cells: hw.cells.filter((c) => Number(c.col) >= 10 && Number(c.col) <= 24).map((c) => ({ row: c.row, col: c.col, value: c.value == null ? null : Math.round(c.value / weeks) })),
  };

  /* Screen × day served-in-interval, last 14 days. */
  const sg = computeGrid({ ...base, filters: { ...f14, to: today - 1 } }, "served_in_interval", "screen", "day");
  const serviceGrid = { rows: sg.rows, cols: sg.cols.map((c) => ({ key: c.key, label: F.dateShort(ds.days[Number(c.key)]) })), cells: sg.cells, target: ctx.settings.targets.servedInInterval };

  /* Funnels. */
  const [fnA, fnO, fnM, fnC, fnP, fnPd] = computeMetrics(base, ["fn_admits", "fn_app_open", "fn_menu_view", "fn_cart", "fn_checkout", "fn_paid"], { noSpark: true });
  const stage = (key: string, label: string, mv: typeof fnA, source: ("BO" | "APP" | "CV" | "CTR")[]) => ({ key, label, value: mv.value ?? 0, compare: mv.compare ?? undefined, source });
  const appFunnel = [stage("admits", "Admits", fnA, ["BO"]), stage("opened", "Opened the app", fnO, ["APP"]), stage("menu", "Viewed menu", fnM, ["APP"]), stage("cart", "Added to cart", fnC, ["APP"]), stage("payment", "Reached payment", fnP, ["APP"]), stage("paid", "Paid", fnPd, ["APP"])];
  const tot = agg(ctx, f28, "total").get("all")!;
  const concessionFunnel = [
    { key: "passed", label: "Passed frontage", value: tot.cvPassed, source: ["CV" as const] },
    { key: "approached", label: "Approached", value: tot.cvApproached, source: ["CV" as const] },
    { key: "joined", label: "Joined queue", value: tot.cvJoined, source: ["CV" as const] },
    { key: "reached", label: "Reached counter", value: tot.cvReached, source: ["CV" as const] },
    { key: "purchased", label: "Purchased (walk-up)", value: tot.cvPurchased, source: ["CTR" as const] },
  ];

  /* Flow (28 days). */
  const fl = new Map<string, number>();
  for (const x of ds.cv.flows) if (x.day >= f28.from && x.day <= today) fl.set(`${x.from}>${x.to}`, (fl.get(`${x.from}>${x.to}`) ?? 0) + x.count);
  const mid: Record<string, string> = { concession_queue: "concession", lounge: "lounge", washrooms: "washrooms", lobby: "straight" };
  const links: ChartFixtures["flow"]["links"] = [];
  for (const [k, v] of fl) {
    const [from, to] = k.split(">");
    if (from === "ticket_check") links.push({ from: "ticket_check", to: mid[to], value: v });
    else links.push({ from: mid[from], to: to === "screen" ? "corridor" : "exit", value: v });
  }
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
    links,
  };

  /* Today's timeline. */
  const spans: ChartFixtures["timeline"]["spans"] = [];
  for (let i = ds.index.showsByDayStart[today]; i < ds.index.showsByDayStart[today + 1]; i++) {
    const sh = ds.shows[i];
    const iv = ctx.intervalOf(i);
    spans.push({
      id: sh.id,
      lane: String(sh.screen),
      from: sh.startAt,
      to: sh.endAt,
      label: movieShort(sh.movieId),
      slot: sh.screen,
      notch: { from: iv.start, to: iv.end },
      lead: { from: iv.start - 10 * MIN_MS, to: iv.start },
      faded: sh.endAt < ctx.now || sh.cancelled,
      edited: ctx.showOverrides[sh.id] != null,
      meta: `${F.count(sh.admits)} admits · ${F.pct(sh.admits / sh.seats, 0)} full`,
    });
  }
  const timeline = { lanes: SCREENS.map((s) => ({ key: String(s.id), label: screenName(s.id) })), spans, domain: [ds.dayStart[today] + 600 * MIN_MS, ds.dayStart[today] + 1530 * MIN_MS] as [number, number], now: ctx.now };

  /* Floor plan: today's latest heat frame and zone occupancy now. */
  const frames = ds.cv.heat.filter((h) => h.kind === "today" && h.t <= ctx.nowMin);
  const frame = frames[frames.length - 1] ?? ds.cv.heat.find((h) => h.kind === "typical");
  const occupancy: Record<string, number> = {};
  for (let i = ds.index.zonesByDayStart[today]; i < ds.index.zonesByDayStart[today + 1]; i++) {
    const z = ds.cv.zones[i];
    if (z.t >= ctx.nowMin) break;
    occupancy[z.zone] = Number(z.occupancyMean.toFixed(1));
  }
  const floor = { zones: ZONES.map((z) => ({ id: z.id as ZoneId, label: z.label, path: z.path, labelAt: z.labelAt, rect: z.rect })), cols: FLOOR_COLS, rows: FLOOR_ROWS, heat: frame ? Array.from(frame.cells) : [], walls: WALLS, occupancy };

  /* Basket histogram (app orders, 28 days) with promo minimums. */
  const bins = new Array(20).fill(0);
  for (let i = ds.index.ordersByDayStart[f28.from]; i < ds.index.ordersByDayStart[today]; i++) {
    const o = ds.orders[i];
    if (o.cancelledAt != null || o.channel === "walkup") continue;
    bins[Math.min(19, Math.floor(o.gross / 50))]++;
  }
  const basket = bins.map((count, b) => ({ from: b * 50, to: b * 50 + 50, count }));
  const basketMarkers = ctx.discounts.filter((x) => x.minSpend && x.status === "active").map((x) => ({ x: x.minSpend!, label: `${x.code} min ${F.inr(x.minSpend!)}` }));

  /* Prep target vs actual median per item. */
  const prepDumbbell = [...items.entries()]
    .map(([key, a]) => {
      const it = ctx.catalog[a.productIdx];
      const p50 = quantile(a, "prep", 0.5);
      return it && p50 != null ? { key, label: it.product.name, a: it.prepMinutes * MIN_MS, b: p50 } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x != null)
    .sort((x, y) => y.b - y.a - (x.b - x.a))
    .slice(0, 8);

  /* Food cost % vs category target. */
  const foodCost = ctx.catalog
    .map((it, i) => {
      const fc = ctx.cost.defaultCost(i);
      return fc == null || it.archived ? null : { key: it.product.id, label: it.product.name, value: fc / it.price, limit: ctx.settings.targets.foodCostPct[it.product.category] };
    })
    .filter((x): x is NonNullable<typeof x> => x != null)
    .sort((a, b) => b.value - b.limit - (a.value - a.limit))
    .slice(0, 7);

  /* Bullets and sparks from the tile hook's compute. */
  const tiles = computeMetrics(base, ["net_sales", "served_in_interval", "labour_pct", "sph"]);
  const monthTarget = (ctx.settings.targets.monthlyNetSales * 28) / 30.4;
  const bullets: ChartFixtures["bullets"] = [
    { key: "sales", label: "Net sales vs target", value: tiles[0].value ?? 0, target: Math.round(monthTarget), compare: tiles[0].compare ?? 0, unit: "inr", direction: "up" },
    { key: "sii", label: "Served before interval ends", value: tiles[1].value ?? 0, target: ctx.settings.targets.servedInInterval, compare: tiles[1].compare ?? 0, unit: "pct", direction: "up" },
    { key: "labour", label: "Labour cost %", value: tiles[2].value ?? 0, target: ctx.settings.targets.labourPct, compare: tiles[2].compare ?? 0, unit: "pct", direction: "down" },
  ];
  const sparks = [
    { key: "net", label: "Net sales", value: tiles[0].display, points: tiles[0].spark.filter((v): v is number => v != null) },
    { key: "sph", label: "Spend per head", value: tiles[3].display, points: tiles[3].spark.filter((v): v is number => v != null) },
    { key: "sii", label: "Served in interval", value: tiles[1].display, points: tiles[1].spark.filter((v): v is number => v != null) },
  ];

  /* Load panels: today per 15 minutes. */
  const loadPanels: ChartFixtures["loadPanels"] = [
    { key: "placed", title: "Orders placed", points: [] },
    { key: "open", title: "Open orders", points: [] },
    { key: "queue", title: "Queue peak, people (CV preview)", points: [] },
  ];
  const o0 = ds.index.ordersByDayStart[today];
  const o1 = ds.index.ordersByDayStart[today + 1];
  for (let m = 600; m < 1560; m += 15) {
    const t0 = ds.dayStart[today] + m * MIN_MS;
    const t1 = t0 + 15 * MIN_MS;
    const future = t0 > ctx.now;
    let placed = 0;
    let open = 0;
    for (let i = o0; i < o1; i++) {
      const o = ds.orders[i];
      if (o.placedAt > ctx.now) break;
      if (o.placedAt >= t0 && o.placedAt < t1) placed++;
      const startOpen = o.releasedAt ?? o.placedAt;
      if (startOpen <= t1 && (o.doneAt ?? Infinity) > t1 && o.cancelledAt == null) open++;
    }
    let ql = 0;
    let qn = 0;
    for (let i = q0; i < q1; i++) {
      const q = ds.cv.queue[i];
      if (q.t >= m && q.t < m + 15) {
        ql = Math.max(ql, q.lenPeak);
        qn++;
      }
    }
    loadPanels[0].points.push({ t: t0, v: future ? null : placed });
    loadPanels[1].points.push({ t: t0, v: future ? null : open });
    loadPanels[2].points.push({ t: t0, v: future || !qn ? null : ql });
  }

  void DAY_PARTS;
  return {
    rangeLabel: "Last 28 days",
    compareLabel: `${F.dateRange(ds.days[today - 55], ds.days[today - 28])}`,
    salesDaily,
    salesCompare,
    salesAnnotations,
    queueDay,
    queueBand,
    intervalShades,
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
    menuQuadrants: { x: 0.7, y: wDen ? Math.round(wNum / wDen) : 0 },
    hourWeekday,
    serviceGrid,
    appFunnel,
    concessionFunnel,
    concessionBranch: { afterKey: "approached", label: "Skipped the queue: app pickup", value: tot.pickupDone },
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
