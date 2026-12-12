/* Navigation model: sidebar groups, page titles and each route's FilterBar mode (plan §2.1, §2.2). */
import { BarChart3, Bell, CalendarClock, ChefHat, Compass, Footprints, Gauge, LayoutDashboard, Package, Percent, Settings, UsersRound, UtensilsCrossed, type LucideIcon } from "lucide-react";

/** full: every control · date: range only · date-compare: range + compare · no-channel: full minus Channel · hidden: no bar · day: Show Timings' day picker. */
export type FilterMode = "full" | "no-channel" | "date" | "date-compare" | "hidden" | "day";

export interface NavItem {
  path: string;
  label: string;
  /** Sidebar label when the full one would truncate beside its tag. */
  short?: string;
  icon: LucideIcon;
  filter: FilterMode;
  tag?: "cv" | "soon";
  /** One-line job of the page (shown on stubs and in the Go-to palette). */
  job: string;
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { path: "/admin", label: "Overview", icon: LayoutDashboard, filter: "full", job: "Today live, the period's health and what to look at next." },
      { path: "/admin/alerts", label: "Alerts", icon: Bell, filter: "date", job: "A ranked inbox of rule breaches, each linking to the evidence." },
    ],
  },
  {
    label: "Performance",
    items: [
      { path: "/admin/sales", label: "Sales", icon: BarChart3, filter: "full", job: "Revenue: when, what, which channel, which film, at what basket." },
      { path: "/admin/operations", label: "Operations", icon: Gauge, filter: "full", job: "Speed, service level per interval, accuracy, and staff and runner load." },
      { path: "/admin/footfall", label: "Footfall & Movement", short: "Footfall", icon: Footprints, filter: "no-channel", tag: "cv", job: "How people move through the lobby and where the concession loses them." },
      { path: "/admin/guests", label: "Guests & Loyalty", icon: UsersRound, filter: "full", job: "Who buys, how often, at which tier, and how they rate us." },
      { path: "/admin/explore", label: "Explore & Compare", icon: Compass, filter: "full", job: "Any metric against any other, at any grain, shareable." },
    ],
  },
  {
    label: "Manage",
    items: [
      { path: "/admin/menu", label: "Menu", icon: UtensilsCrossed, filter: "hidden", job: "Items, prices, availability and options." },
      { path: "/admin/discounts", label: "Discounts", icon: Percent, filter: "date-compare", job: "Create and manage promo codes; judge each by ROI." },
      { path: "/admin/shows", label: "Show Timings", icon: CalendarClock, filter: "day", job: "Shows and intervals in sync with the box office; collisions ahead." },
      { path: "/admin/recipes", label: "Recipes & Costing", icon: ChefHat, filter: "date", job: "Ingredient costs, recipes, margins and menu-engineering class." },
      { path: "/admin/inventory", label: "Inventory", icon: Package, filter: "hidden", tag: "soon", job: "Preview of stock on hand, par levels and depletion." },
    ],
  },
  {
    label: null,
    items: [{ path: "/admin/settings", label: "Settings", icon: Settings, filter: "hidden", job: "Targets, alert thresholds, costing assumptions, data sources, reset." }],
  },
];

export const NAV_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);

/** The nav item owning a pathname (longest prefix; /admin matches only itself). */
export function navItemFor(pathname: string): NavItem | null {
  const p = pathname.replace(/\/+$/, "") || "/admin";
  if (p === "/admin") return NAV_ITEMS[0];
  let best: NavItem | null = null;
  for (const it of NAV_ITEMS) if (it.path !== "/admin" && (p === it.path || p.startsWith(it.path + "/")) && (!best || it.path.length > best.path.length)) best = it;
  return best;
}
