import { Gift, House, Popcorn, ReceiptText, type LucideIcon } from "lucide-react";

/** Route metadata the shell uses for chrome + transitions. */

export const TAB_ROOTS = ["/home", "/menu", "/orders", "/rewards"];

/** Pushed screens that still show the tab bar (not task flows). */
const TAB_BAR_PUSHED = [/^\/you$/, /^\/movies\/[^/]+$/, /^\/notifications$/];

export function isTabRoot(path: string): boolean {
  return TAB_ROOTS.includes(path);
}

/** Tab bar: tab roots + light pushed screens. Hidden on task flows (welcome, cart, ticket, QR, search, group). */
export function showsTabBar(path: string): boolean {
  return isTabRoot(path) || TAB_BAR_PUSHED.some((r) => r.test(path));
}

/** Docked slot (cart bar / live order pill): tab screens only. */
export function showsDockedSlot(path: string): boolean {
  return isTabRoot(path);
}

/** Navigation depth: 0 for tabs, then one per pushed level. Drives push direction. */
export function depthOf(path: string): number {
  if (isTabRoot(path) || path === "/welcome") return 0;
  return path.split("/").filter(Boolean).length === 1 ? 1 : path.split("/").filter(Boolean).length - 1;
}

/** The four tabs. */
export const TABS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/home", label: "Home", icon: House },
  { to: "/menu", label: "Menu", icon: Popcorn },
  { to: "/orders", label: "Orders", icon: ReceiptText },
  { to: "/rewards", label: "Rewards", icon: Gift },
];
