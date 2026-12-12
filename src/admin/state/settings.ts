/* Admin settings: targets, alert thresholds, costing assumptions (plan §4.13).
   Edited through the admin store (with Undo); defaults here. */
import type { ProductCategory } from "@/types";

export type AlertRuleId =
  | "interval_service"
  | "food_cost"
  | "discount_roi"
  | "stockout"
  | "queue_length"
  | "queue_abandon"
  | "reconciliation"
  | "low_rating"
  | "interval_collision"
  | "labour_pct";

export interface AlertRuleSetting {
  enabled: boolean;
  /** The rule's main threshold, in the unit the rule documents. */
  threshold: number;
  /** Secondary parameter (minutes for queue length, min orders for service level…). */
  param?: number;
}

export interface Settings {
  targets: {
    /** Monthly net sales target (₹). Period targets prorate by day. */
    monthlyNetSales: number;
    sph: number;
    servedInInterval: number;
    foodCostPct: Record<ProductCategory, number>;
    labourPct: number;
    rating: number;
    contributionPct: number;
  };
  alerts: Record<AlertRuleId, AlertRuleSetting>;
  costing: {
    gstRate: number;
    /** ₹ per hour */
    labourRateCounter: number;
    labourRateRunner: number;
    /** Orders per 5 minutes one counter staff member can hand over. */
    counterCapacityPerStaff: number;
    elasticity: number;
    pointValue: number;
  };
  /** Days CV coverage must clear to count in averages. */
  cvCoverageFloor: number;
}

export const DEFAULT_SETTINGS: Settings = {
  targets: {
    monthlyNetSales: 4_000_000,
    sph: 110,
    servedInInterval: 0.95,
    foodCostPct: { combos: 0.3, popcorn: 0.2, snacks: 0.35, beverages: 0.24, desserts: 0.32 },
    labourPct: 0.16,
    rating: 4.3,
    contributionPct: 0.7,
  },
  alerts: {
    interval_service: { enabled: true, threshold: 0.85, param: 8 },
    food_cost: { enabled: true, threshold: 0 },
    discount_roi: { enabled: true, threshold: 1 },
    stockout: { enabled: true, threshold: 4 },
    queue_length: { enabled: true, threshold: 12, param: 9 },
    queue_abandon: { enabled: true, threshold: 0.15 },
    reconciliation: { enabled: true, threshold: 1.05, param: 1.15 },
    low_rating: { enabled: true, threshold: 4.0, param: 25 },
    interval_collision: { enabled: true, threshold: 1.0 },
    labour_pct: { enabled: true, threshold: 0 },
  },
  costing: {
    gstRate: 0.05,
    labourRateCounter: 180,
    labourRateRunner: 150,
    counterCapacityPerStaff: 3.2,
    elasticity: -0.6,
    pointValue: 0.25,
  },
  cvCoverageFloor: 0.8,
};

export const ALERT_RULE_META: Record<AlertRuleId, { name: string; unit: string; thresholdLabel: string; paramLabel?: string }> = {
  interval_service: { name: "Interval served late", unit: "%", thresholdLabel: "Alert when served before the interval ends falls below", paramLabel: "Minimum interval orders" },
  food_cost: { name: "Food cost over target", unit: "pp", thresholdLabel: "Tolerance above the category target (pp)" },
  discount_roi: { name: "Discount not paying back", unit: "×", thresholdLabel: "Alert when ROI over the range is below" },
  stockout: { name: "Long stock-out", unit: "h", thresholdLabel: "Alert after an item is unavailable for (hours)" },
  queue_length: { name: "Long queue", unit: "people", thresholdLabel: "Queue length above", paramLabel: "For at least (minutes)" },
  queue_abandon: { name: "Queue abandonment", unit: "%", thresholdLabel: "Daily abandonment above" },
  reconciliation: { name: "Admits vs CV entries", unit: "×", thresholdLabel: "Expected band, low", paramLabel: "Expected band, high" },
  low_rating: { name: "Low ratings", unit: "★", thresholdLabel: "Average rating below", paramLabel: "Minimum ratings" },
  interval_collision: { name: "Interval collision", unit: "× capacity", thresholdLabel: "Expected load above capacity ×" },
  labour_pct: { name: "Labour cost over target", unit: "pp", thresholdLabel: "Tolerance above the labour target (pp)" },
};
