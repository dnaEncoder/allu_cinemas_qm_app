import { Armchair, CupSoda, Gift, IceCreamCone, Popcorn, Tag, type LucideIcon } from "lucide-react";
import type { RewardDef } from "@/types";

export const REWARD_ICONS: Record<RewardDef["icon"], LucideIcon> = {
  popcorn: Popcorn,
  tag: Tag,
  gift: Gift,
  armchair: Armchair,
  cup: CupSoda,
  "ice-cream": IceCreamCone,
};
