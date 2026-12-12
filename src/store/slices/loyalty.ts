import type { LoyaltyActivity, Voucher } from "@/types";
import type { LoyaltySlice, SliceCreator } from "../types";
import { STARTING_POINTS, getReward, seedActivity } from "@/data/rewards";
import { uid, voucherCode } from "@/lib/ids";
import { appNow } from "../clock";

export const loyaltyInitial = (now: number) => ({
  points: STARTING_POINTS,
  statusPoints: STARTING_POINTS,
  vouchers: [] as Voucher[],
  loyaltyActivity: seedActivity(now) as LoyaltyActivity[],
});

export const createLoyaltySlice: SliceCreator<LoyaltySlice> = (set, get) => ({
  ...loyaltyInitial(Date.now()),

  redeemReward: (rewardId) => {
    const reward = getReward(rewardId);
    const state = get();
    if (!reward) return { ok: false, reason: "Reward not found" };
    if (state.points < reward.points) {
      return { ok: false, reason: `You need ${reward.points - state.points} more points` };
    }
    const now = appNow(state);
    const voucher: Voucher = {
      id: uid("v"),
      rewardId: reward.id,
      title: reward.name,
      code: voucherCode(),
      benefit: reward.benefit,
      createdAt: now,
      expiresAt: now + reward.validDays * 86_400_000,
    };
    set((s) => ({ vouchers: [voucher, ...s.vouchers] }));
    state.addPoints(-reward.points, `Redeemed · ${reward.name}`, "redeemed");
    return { ok: true, voucher };
  },

  addPoints: (delta, label, kind, orderId) => {
    const at = appNow(get());
    const entry: LoyaltyActivity = { id: uid("act"), kind, label, points: delta, at, orderId };
    set((s) => ({
      points: Math.max(0, s.points + delta),
      statusPoints: kind === "earned" || kind === "bonus" ? s.statusPoints + Math.max(0, delta) : s.statusPoints,
      loyaltyActivity: [entry, ...s.loyaltyActivity],
    }));
  },
});
