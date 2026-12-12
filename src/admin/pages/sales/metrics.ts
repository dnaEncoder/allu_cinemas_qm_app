/* Sales page metrics (plan §8.0: a stream registers what it needs in its own folder; registry.ts is
   never edited). Only the deductions ledger's bottom line, which the dictionary does not carry.
   Imported for its side effect by SalesPage. */
import { registerMetric } from "../../metrics/registry";
import * as F from "../../metrics/format";
import type { Grain } from "../../metrics/types";

const ORDER: Grain[] = ["total", "day", "week", "hour", "hourOfDay", "weekday", "show", "interval", "screen", "movie", "dayPart", "channel", "tier", "payment", "promo"];

registerMetric({
  id: "sl_collected",
  name: "Collected",
  group: "Sales",
  definition: "What guests paid for the concession, net of refunds: net sales plus GST and seat-delivery fees, minus refunds.",
  formula: "net_sales + tax + delivery_fees − refund_value",
  sources: ["APP", "CTR"],
  unit: "inr",
  format: (v, o) => (o?.compact ? F.inrCompact(v) : F.inr(v)),
  direction: "up",
  epsilon: 1,
  additive: true,
  grains: ORDER,
  kind: "scalar",
  compute: (a) => a.net + a.tax + a.fee - a.refund,
  appears: ["Sales"],
});

export const SALES_METRICS = ["sl_collected"] as const;
