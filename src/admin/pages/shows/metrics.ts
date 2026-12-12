/* Stream C metric for Show Timings (plan §8.0: streams register their own metrics). The registry
   has the pre-order share but not the count the shows table needs. Imported for its side effect. */
import { registerMetric } from "../../metrics/registry";
import * as F from "../../metrics/format";
import type { Grain } from "../../metrics/types";

const ORDER: Grain[] = ["total", "day", "week", "hour", "hourOfDay", "weekday", "show", "interval", "screen", "movie", "dayPart", "channel", "tier", "payment", "promo"];

registerMetric({
  id: "sc_interval_preorders",
  name: "Interval pre-orders",
  short: "Pre-orders",
  group: "Sales",
  definition: "Orders scheduled in advance for a show's interval (placed before it, released to the counter 10 minutes ahead). Today counts those placed so far.",
  formula: "count(paid orders scheduled for the interval)",
  sources: ["APP"],
  unit: "count",
  format: (v, o) => (o?.compact ? F.countCompact(v) : F.count(v, o)),
  direction: "up",
  epsilon: 0.5,
  additive: true,
  grains: ORDER,
  kind: "scalar",
  compute: (a) => a.scheduled,
  appears: ["Shows"],
});
