/* Stream A metrics (plan §8.0: streams add metrics through registerMetric in their own folder).
   Only what the Overview journey funnel needs that the registry does not already carry. Imported
   for its side effect by every Stream A page. */
import { registerMetric } from "../../../metrics/registry";
import * as F from "../../../metrics/format";
import type { Grain } from "../../../metrics/types";

const SHOWG: Grain[] = ["total", "day", "week", "weekday", "show", "interval", "screen", "movie", "dayPart"];
const ORDER: Grain[] = ["total", "day", "week", "hour", "hourOfDay", "weekday", "show", "interval", "screen", "movie", "dayPart", "channel", "tier", "payment", "promo"];

registerMetric({
  id: "sa_journey_engaged",
  name: "Engaged with the concession",
  short: "Engaged",
  group: "Composite",
  definition: "App sessions that added to cart for the show, plus parties who joined the concession queue (CV): everyone who started buying.",
  formula: "fn_cart + queue joins",
  sources: ["APP", "CV"],
  unit: "count",
  format: (v, o) => (o?.compact ? F.countCompact(v) : F.count(v, o)),
  direction: "up",
  epsilon: 0.5,
  additive: true,
  grains: SHOWG,
  kind: "scalar",
  compute: (a) => (a.shows ? a.fnCart + a.cvJoined : null),
  appears: ["Overview"],
});

registerMetric({
  id: "sa_interval_served",
  name: "Interval orders served in time",
  short: "Served in time",
  group: "Operations",
  definition: "Interval-window orders handed over before the interval ended.",
  formula: "count(interval orders with doneAt ≤ intervalEnd)",
  sources: ["CTR", "BO"],
  unit: "count",
  format: (v, o) => (o?.compact ? F.countCompact(v) : F.count(v, o)),
  direction: "up",
  epsilon: 0.5,
  additive: true,
  grains: ORDER,
  kind: "scalar",
  compute: (a) => a.intervalServed,
  appears: ["Overview", "Operations"],
});

export const STREAM_A_METRICS = ["sa_journey_engaged", "sa_interval_served"] as const;
