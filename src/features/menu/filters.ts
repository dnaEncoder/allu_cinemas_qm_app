import { Heart, IndianRupee, Leaf, Zap, type LucideIcon } from "lucide-react";
import type { Product, ProductCategory } from "@/types";

export type MenuFilter = "quick" | "veg" | "budget" | "saved";

/** The three visible filter chips (Saved is toggled from the header heart). */
export const FILTER_CHIPS: { id: Exclude<MenuFilter, "saved">; label: string; icon: LucideIcon }[] = [
  { id: "quick", label: "Under 5 min", icon: Zap },
  { id: "veg", label: "Veg only", icon: Leaf },
  { id: "budget", label: "Under ₹200", icon: IndianRupee },
];

export const SAVED_ICON = Heart;

export function matchesFilters(p: Product, filters: ReadonlySet<MenuFilter>, favourites: readonly string[]): boolean {
  if (filters.has("quick") && p.prepMinutes >= 5) return false;
  if (filters.has("veg") && !p.veg) return false;
  if (filters.has("budget") && p.basePrice >= 200) return false;
  if (filters.has("saved") && !favourites.includes(p.id)) return false;
  return true;
}

/** "veg, under ₹200 and ready in under 5 min" for the empty state. */
export function describeFilters(filters: ReadonlySet<MenuFilter>): string {
  const parts: string[] = [];
  if (filters.has("saved")) parts.push("in your favourites");
  if (filters.has("veg")) parts.push("veg");
  if (filters.has("budget")) parts.push("under ₹200");
  if (filters.has("quick")) parts.push("ready in under 5 min");
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** Category presentation on the menu. */
export const CATEGORY_META: Record<ProductCategory, { layout: "grid" | "rows"; subtitle: string }> = {
  combos: { layout: "grid", subtitle: "Best value for the interval" },
  popcorn: { layout: "grid", subtitle: "Popped fresh every few minutes" },
  snacks: { layout: "rows", subtitle: "Hot from the kitchen" },
  beverages: { layout: "rows", subtitle: "Chilled at the counter" },
  desserts: { layout: "rows", subtitle: "A sweet second half" },
};
