/* Stream C metrics for Discounts (plan §8.0: streams register their own metrics). The registry's
   discount_rate counts vouchers and points too; the Discounts page needs promo codes alone, across
   every code. Imported for its side effect. */
import { registerMetric } from "../../metrics/registry";
import * as F from "../../metrics/format";
import type { Grain } from "../../metrics/types";

const ORDER: Grain[] = ["total", "day", "week", "hour", "hourOfDay", "weekday", "show", "interval", "screen", "movie", "dayPart", "channel", "tier", "payment", "promo"];

registerMetric({
  id: "dc_promo_cost",
  name: "Discount cost",
  short: "Promo cost",
  group: "Discounts",
  definition: "Value taken off orders by promo codes, every code together. Loyalty vouchers and points are not included.",
  formula: "Σ promo-code discount",
  sources: ["APP"],
  unit: "inr",
  format: (v, o) => (o?.compact ? F.inrCompact(v, o) : F.inr(v, o)),
  direction: "down",
  epsilon: 1,
  additive: true,
  grains: ORDER,
  kind: "scalar",
  compute: (a) => a.promoDisc,
  appears: ["Discounts"],
});

registerMetric({
  id: "dc_promo_rate",
  name: "Discount rate",
  short: "Promo rate",
  group: "Discounts",
  definition: "Share of gross sales given back through promo codes (vouchers and points excluded).",
  formula: "Σ promo-code discount ÷ gross_sales",
  sources: ["APP", "CTR"],
  unit: "pct",
  format: (v, o) => F.pct(v, 1, o),
  direction: "down",
  epsilon: 0.0005,
  additive: false,
  grains: ORDER,
  kind: "scalar",
  compute: (a) => (a.gross ? a.promoDisc / a.gross : null),
  appears: ["Discounts"],
});
