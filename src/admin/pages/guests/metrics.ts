/* Guests & Loyalty page metrics (plan §8.0: streams add metrics with registerMetric in their own folder).
   Only what the page needs that the registry does not already carry. Imported for its side effect. */
import { registerMetric } from "../../metrics/registry";
import * as F from "../../metrics/format";
import type { Grain } from "../../metrics/types";

const ORDER: Grain[] = ["total", "day", "week", "hour", "hourOfDay", "weekday", "show", "interval", "screen", "movie", "dayPart", "channel", "tier", "payment", "promo"];

registerMetric({
  id: "gu_orders_per_guest",
  name: "Orders per guest",
  short: "Orders/guest",
  group: "Guests",
  definition: "App orders per active guest in the period.",
  formula: "app orders ÷ active_guests",
  sources: ["APP"],
  unit: "decimal",
  format: (v, o) => F.dec1(v, o),
  direction: "up",
  epsilon: 0.02,
  additive: false,
  grains: ORDER,
  kind: "scalar",
  compute: (a) => (a.guests?.size ? a.appOrders / a.guests.size : null),
  appears: ["Guests"],
  appOnly: true,
});

registerMetric({
  id: "gu_returning_guests",
  name: "Returning guests",
  short: "Returning",
  group: "Guests",
  definition: "Active guests whose first app order came before the period.",
  formula: "active_guests − new_guests",
  sources: ["APP"],
  unit: "people",
  format: (v, o) => (o?.compact ? F.countCompact(v) : F.count(v, o)),
  direction: "up",
  epsilon: 0.5,
  additive: false,
  grains: ORDER,
  kind: "scalar",
  compute: (a, c) => {
    if (!a.guests) return 0;
    const fd = c.ds.index.guestFirstDay;
    let n = 0;
    for (const g of a.guests) if (fd[g] < a.fromDay) n++;
    return n;
  },
  appears: ["Guests"],
  appOnly: true,
});
