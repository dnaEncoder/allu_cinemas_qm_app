import type { LoyaltyActivity, RewardDef, Tier } from "@/types";

/** Four tiers. Tier is computed from status points (earned, never reduced by redemptions). */
export const TIERS: Tier[] = [
  { id: "blue", name: "Blue", min: 0, perks: ["1 point per ₹15", "Birthday popcorn"] },
  { id: "gold", name: "Gold", min: 1000, perks: ["1 point per ₹15", "Priority counter", "Free upsize once a month"] },
  { id: "grandeur", name: "Grandeur", min: 1500, perks: ["Seat delivery fee waived", "Priority counter", "Early access to premieres"] },
  { id: "legacy", name: "Legacy", min: 3000, perks: ["Free seat delivery", "Recliner upgrades", "Lounge access", "Premiere invites"] },
];

export const STARTING_POINTS = 1240;

/** Value of one point when redeemed at checkout (₹). 400 pts = ₹100. */
export const POINT_VALUE_INR = 0.25;
/** Points redeem in steps of this many. */
export const POINTS_STEP = 100;

/** Points earned for a collected order. */
export function pointsForOrder(total: number): number {
  return Math.max(20, Math.round(total / 15));
}

/** Bonus for rating an order. */
export const RATING_BONUS_POINTS = 10;

/** Rewards catalogue. Redeeming one deducts points and creates a Voucher. */
export const REWARDS: RewardDef[] = [
  {
    id: "fifty-off",
    name: "₹50 off any order",
    description: "On orders over ₹200.",
    points: 250,
    icon: "tag",
    benefit: { kind: "flat", amount: 50, minSpend: 200 },
    validDays: 30,
  },
  {
    id: "popcorn-upgrade",
    name: "Free combo upsize",
    description: "₹120 off any combo, the price of going Large.",
    points: 300,
    icon: "popcorn",
    benefit: { kind: "flat", amount: 120, category: "combos" },
    validDays: 30,
  },
  {
    id: "combo-100",
    name: "₹100 off on Combos",
    description: "On combo orders over ₹300.",
    points: 500,
    icon: "gift",
    benefit: { kind: "flat", amount: 100, minSpend: 300, category: "combos" },
    validDays: 30,
  },
  {
    id: "free-brownie",
    name: "Free Brownie Sundae",
    description: "Add a Brownie Sundae to your order and it's on us.",
    points: 700,
    icon: "ice-cream",
    benefit: { kind: "free-item", productId: "brownie-sundae" },
    validDays: 60,
  },
  {
    id: "premium-seat",
    name: "Premium seat upgrade",
    description: "Upgrade to a recliner on your next booking. Show the code at the box office.",
    points: 1200,
    icon: "armchair",
    benefit: { kind: "perk" },
    validDays: 90,
  },
];

export function getReward(id: string): RewardDef | undefined {
  return REWARDS.find((r) => r.id === id);
}

const DAY = 86_400_000;

/** Seed activity for first run. Sums to STARTING_POINTS (1240), all earned, so status points = 1240 (Gold). */
export function seedActivity(now: number): LoyaltyActivity[] {
  return [
    { id: "seed-act-4", kind: "earned", label: "Interval order · Devara Part 1", points: 42, at: now - 6 * DAY, orderId: "CF30418" },
    { id: "seed-act-3", kind: "bonus", label: "Birthday bonus", points: 80, at: now - 13 * DAY },
    { id: "seed-act-2", kind: "earned", label: "Interval order · Inside Out 2", points: 38, at: now - 20 * DAY, orderId: "CF27755" },
    { id: "seed-act-1", kind: "bonus", label: "Points moved from your Allu Movies card", points: 1080, at: now - 60 * DAY },
  ];
}
