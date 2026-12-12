/* The accumulator (plan §6.5): one additive record per group. Ratios are computed from summed
   numerators and denominators at the requested grain, never by averaging ratios. Medians and
   p90s come from fixed-bin histograms (10-second bins, 30 minutes + overflow), so they merge. */

export const HIST_BIN_MS = 10_000;
export const HIST_BINS = 181; // 0..30 min in 10 s steps + overflow
export const H = {
  accept: 0,
  prep: 1,
  handover: 2,
  delivery: 3,
  fulfil: 4,
  runnerWait: 5,
  issueResolve: 6,
  queueWait: 7,
} as const;
export type HistKey = keyof typeof H;
const NH = 8;

/** Discount baseline cells: dayPart (4) × tier-or-walkup (5) × fulfilment (2). */
export const CELLS = 40;

export interface Acc {
  key: string;
  /* ----- orders (APP + CTR) ----- */
  placed: number;
  cancelled: number;
  orders: number;
  gross: number;
  discount: number;
  promoDisc: number;
  voucherDisc: number;
  pointsDisc: number;
  net: number;
  tax: number;
  fee: number;
  refund: number;
  units: number;
  lineCount: number;
  covers: number;
  appOrders: number;
  appNet: number;
  seatOrders: number;
  seatNet: number;
  pickupOrders: number;
  pickupNet: number;
  walkupOrders: number;
  walkupNet: number;
  scheduled: number;
  intervalOrders: number;
  intervalNet: number;
  intervalCogs: number;
  intervalServed: number;
  intervalMissed: number;
  /** App interval orders (queue-minutes saved). */
  appIntervalOrders: number;
  foodOrders: number;
  attachOrders: number;
  comboNet: number;
  sizeLines: number;
  upsizeLines: number;
  late: number;
  pickupDone: number;
  uncollected: number;
  nudges: number;
  prepCounted: number;
  prepOnTarget: number;
  issues: number;
  issueWrong: number;
  issueMissing: number;
  issueLate: number;
  issueCold: number;
  issueOther: number;
  rated: number;
  ratingSum: number;
  lowRatings: number;
  mismatches: number;
  handovers: number;
  counterPayPlaced: number;
  qrExpired: number;
  groupOrders: number;
  pointsIssued: number;
  pointsRedeemed: number;
  rewardRedemptions: number;
  /** Late-order rating buckets for wait_to_rating: by whole fulfil minute 0..20. */
  ratingByMin: Float64Array | null;
  ratedByMin: Float64Array | null;
  /** Σ units × current recipe cost ("at today's costs"). */
  cogs: number;
  /** Σ units × current menu price (incl. option deltas): "at today's menu". */
  menuValue: number;
  /** Lines whose item has no recipe (new items): their units are excluded from margins. */
  uncostedUnits: number;
  /** Seat deliveries completed (runner trips). */
  seatDone: number;
  /** Σ (done − out) for seat orders inside interval windows (runner utilisation). */
  runnerBusyMs: number;
  /* ----- discounts (Filters.promo set: redeeming vs matched baseline) ----- */
  redeemOrders: number;
  redeemNet: number;
  redeemGross: number;
  redeemCogs: number;
  redeemDisc: number;
  redeemNewGuest: number;
  redeemNewContribution: number;
  redeemStretch: number;
  eligibleOrders: number;
  cellBaseNet: Float64Array | null;
  cellBaseContribution: Float64Array | null;
  cellBaseN: Float64Array | null;
  cellRedeemN: Float64Array | null;
  /* ----- shows (BO) ----- */
  /** > 0 when the slice had a partial channel filter: admits can't be split by channel, so per-head
      ratios (orders in these channels ÷ all admits) are undefined. */
  channelScoped: number;
  shows: number;
  admits: number;
  seats: number;
  intervalMinutes: number;
  lobbyDwellAdmits: number;
  peakOpenMax: number;
  peakOpenSum: number;
  throughputMax: number;
  staffLoadMax: number;
  /** App funnel sessions. */
  fnOpened: number;
  fnMenu: number;
  fnCart: number;
  fnPay: number;
  fnPaid: number;
  /** CV concession funnel (parties) per show. */
  cvPassed: number;
  cvApproached: number;
  cvJoined: number;
  cvReached: number;
  cvAbandoned: number;
  cvPurchased: number;
  /* ----- CV, venue-wide time buckets ----- */
  footfall: number;
  queueLenMinutes: number;
  queueMinutes: number;
  queueLenPeak: number;
  queueJoined: number;
  queueAbandoned: number;
  queueReached: number;
  /** Zone grain: occupancy × minutes, peak, dwell × weight. */
  zoneOccMinutes: number;
  zoneMinutes: number;
  zonePeak: number;
  zoneDwellSum: number;
  zoneDwellW: number;
  zoneEntries: number;
  cvCoverageSum: number;
  cvDays: number;
  cvEntries: number;
  cvAdmits: number;
  /* ----- labour (CFG) ----- */
  labourHours: number;
  counterHours: number;
  runnerHours: number;
  labourCost: number;
  runnerCost: number;
  /** Interval-window runner hours (for utilisation). */
  runnerIntervalHours: number;
  /* ----- stock and counter switch ----- */
  stockoutMinutes: number;
  pauseMinutes: number;
  /* ----- guests ----- */
  guests: Set<number> | null;
  /* ----- bookkeeping ----- */
  fromDay: number;
  toDay: number;
  days: Set<number> | null;
  /** Stage-time histograms, 8 × HIST_BINS, allocated on first sample. */
  hist: Uint32Array | null;
  /** Item grain: catalog index; filled by the aggregator. */
  productIdx: number;
  /** Item grain: slice totals (popularity index, mix share). */
  sliceUnits: number;
  sliceNet: number;
  sliceItems: number;
  /** Item grain: slice Σ(menu value − cogs) and costed units (menu-engineering weighted margin). */
  sliceMargin: number;
  sliceCostedUnits: number;
  /* ----- composites (filled in the aggregation pass) ----- */
  /** Σ max(0, best comparable SPH − show SPH) × admits. */
  sphGap: number;
  /** Σ stock-out minutes × the item's typical net sales per minute at that weekday and hour. */
  stockoutLoss: number;
  /** Expected orders from BO admits × trailing strike (staff fit). */
  expectedOrders: number;
  /** Counter capacity in orders over the slice (counter staff × capacity per 5 min). */
  counterCapacity: number;
  /** Σ app interval orders × the CV queue wait in their interval (ms). */
  queueSavedMs: number;
}

export function newAcc(key: string): Acc {
  return {
    key,
    placed: 0,
    cancelled: 0,
    orders: 0,
    gross: 0,
    discount: 0,
    promoDisc: 0,
    voucherDisc: 0,
    pointsDisc: 0,
    net: 0,
    tax: 0,
    fee: 0,
    refund: 0,
    units: 0,
    lineCount: 0,
    covers: 0,
    appOrders: 0,
    appNet: 0,
    seatOrders: 0,
    seatNet: 0,
    pickupOrders: 0,
    pickupNet: 0,
    walkupOrders: 0,
    walkupNet: 0,
    scheduled: 0,
    intervalOrders: 0,
    intervalNet: 0,
    intervalCogs: 0,
    intervalServed: 0,
    intervalMissed: 0,
    appIntervalOrders: 0,
    foodOrders: 0,
    attachOrders: 0,
    comboNet: 0,
    sizeLines: 0,
    upsizeLines: 0,
    late: 0,
    pickupDone: 0,
    uncollected: 0,
    nudges: 0,
    prepCounted: 0,
    prepOnTarget: 0,
    issues: 0,
    issueWrong: 0,
    issueMissing: 0,
    issueLate: 0,
    issueCold: 0,
    issueOther: 0,
    rated: 0,
    ratingSum: 0,
    lowRatings: 0,
    mismatches: 0,
    handovers: 0,
    counterPayPlaced: 0,
    qrExpired: 0,
    groupOrders: 0,
    pointsIssued: 0,
    pointsRedeemed: 0,
    rewardRedemptions: 0,
    ratingByMin: null,
    ratedByMin: null,
    cogs: 0,
    menuValue: 0,
    uncostedUnits: 0,
    seatDone: 0,
    runnerBusyMs: 0,
    redeemOrders: 0,
    redeemNet: 0,
    redeemGross: 0,
    redeemCogs: 0,
    redeemDisc: 0,
    redeemNewGuest: 0,
    redeemNewContribution: 0,
    redeemStretch: 0,
    eligibleOrders: 0,
    cellBaseNet: null,
    cellBaseContribution: null,
    cellBaseN: null,
    cellRedeemN: null,
    channelScoped: 0,
    shows: 0,
    admits: 0,
    seats: 0,
    intervalMinutes: 0,
    lobbyDwellAdmits: 0,
    peakOpenMax: 0,
    peakOpenSum: 0,
    throughputMax: 0,
    staffLoadMax: 0,
    fnOpened: 0,
    fnMenu: 0,
    fnCart: 0,
    fnPay: 0,
    fnPaid: 0,
    cvPassed: 0,
    cvApproached: 0,
    cvJoined: 0,
    cvReached: 0,
    cvAbandoned: 0,
    cvPurchased: 0,
    footfall: 0,
    queueLenMinutes: 0,
    queueMinutes: 0,
    queueLenPeak: 0,
    queueJoined: 0,
    queueAbandoned: 0,
    queueReached: 0,
    zoneOccMinutes: 0,
    zoneMinutes: 0,
    zonePeak: 0,
    zoneDwellSum: 0,
    zoneDwellW: 0,
    zoneEntries: 0,
    cvCoverageSum: 0,
    cvDays: 0,
    cvEntries: 0,
    cvAdmits: 0,
    labourHours: 0,
    counterHours: 0,
    runnerHours: 0,
    labourCost: 0,
    runnerCost: 0,
    runnerIntervalHours: 0,
    stockoutMinutes: 0,
    pauseMinutes: 0,
    guests: null,
    fromDay: Infinity,
    toDay: -Infinity,
    days: null,
    hist: null,
    productIdx: -1,
    sliceUnits: 0,
    sliceNet: 0,
    sliceItems: 0,
    sliceMargin: 0,
    sliceCostedUnits: 0,
    sphGap: 0,
    stockoutLoss: 0,
    expectedOrders: 0,
    counterCapacity: 0,
    queueSavedMs: 0,
  };
}

export function addHist(a: Acc, k: HistKey, ms: number, weight = 1): void {
  if (!(ms >= 0)) return;
  if (!a.hist) a.hist = new Uint32Array(NH * HIST_BINS);
  const bin = Math.min(HIST_BINS - 1, Math.floor(ms / HIST_BIN_MS));
  a.hist[H[k] * HIST_BINS + bin] += weight;
}

/** Quantile (0..1) of a histogram in ms (bin centre), or null with no samples. */
export function quantile(a: Acc, k: HistKey, q: number): number | null {
  if (!a.hist) return null;
  const off = H[k] * HIST_BINS;
  let n = 0;
  for (let i = 0; i < HIST_BINS; i++) n += a.hist[off + i];
  if (n === 0) return null;
  const target = q * (n - 1);
  let c = 0;
  for (let i = 0; i < HIST_BINS; i++) {
    c += a.hist[off + i];
    if (c > target) return (i + 0.5) * HIST_BIN_MS;
  }
  return (HIST_BINS - 0.5) * HIST_BIN_MS;
}

export function histCount(a: Acc, k: HistKey): number {
  if (!a.hist) return 0;
  const off = H[k] * HIST_BINS;
  let n = 0;
  for (let i = 0; i < HIST_BINS; i++) n += a.hist[off + i];
  return n;
}

export function markDay(a: Acc, day: number): void {
  if (day < a.fromDay) a.fromDay = day;
  if (day > a.toDay) a.toDay = day;
  (a.days ??= new Set()).add(day);
}

const MAX_KEYS = new Set(["peakOpenMax", "throughputMax", "staffLoadMax", "queueLenPeak", "zonePeak"]);

/** Merge b into a (sums; maxima for peak fields; unions for sets). */
export function mergeAcc(a: Acc, b: Acc): Acc {
  for (const k of Object.keys(b) as (keyof Acc)[]) {
    const v = b[k];
    if (typeof v === "number") {
      if (k === "fromDay") a.fromDay = Math.min(a.fromDay, v);
      else if (k === "toDay") a.toDay = Math.max(a.toDay, v);
      else if (k === "productIdx") a.productIdx = a.productIdx < 0 ? v : a.productIdx;
      else if (MAX_KEYS.has(k)) (a[k] as number) = Math.max(a[k] as number, v);
      else if (k.startsWith("slice")) (a[k] as number) = Math.max(a[k] as number, v);
      else (a[k] as number) += v;
    }
  }
  const arr = (x: Float64Array | null, y: Float64Array | null) => {
    if (!y) return x;
    if (!x) return Float64Array.from(y);
    for (let i = 0; i < y.length; i++) x[i] += y[i];
    return x;
  };
  a.ratingByMin = arr(a.ratingByMin, b.ratingByMin);
  a.ratedByMin = arr(a.ratedByMin, b.ratedByMin);
  a.cellBaseNet = arr(a.cellBaseNet, b.cellBaseNet);
  a.cellBaseContribution = arr(a.cellBaseContribution, b.cellBaseContribution);
  a.cellBaseN = arr(a.cellBaseN, b.cellBaseN);
  a.cellRedeemN = arr(a.cellRedeemN, b.cellRedeemN);
  if (b.hist) {
    if (!a.hist) a.hist = Uint32Array.from(b.hist);
    else for (let i = 0; i < b.hist.length; i++) a.hist[i] += b.hist[i];
  }
  if (b.guests) {
    a.guests ??= new Set();
    for (const g of b.guests) a.guests.add(g);
  }
  if (b.days) {
    a.days ??= new Set();
    for (const d of b.days) a.days.add(d);
  }
  return a;
}
