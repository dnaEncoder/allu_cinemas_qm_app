import { NavLink, useLocation } from "react-router-dom";
import { scrollActiveScreenToTop } from "@/components/ui/scroll-memory";
import { cn } from "@/lib/cn";
import { useActiveOrders } from "@/store/hooks";
import { TABS } from "./route-config";

/** Light blur tab bar: 4 tabs, active = primary icon + label with a gold dot. 64px + safe area. */
export function TabBar() {
  const activeCount = useActiveOrders().length;
  const { pathname } = useLocation();
  return (
    <nav aria-label="Primary" className="absolute inset-x-0 bottom-0 z-30 border-t border-hairline glass safe-bottom">
      <ul className="grid h-16 grid-cols-4">
        {TABS.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex">
            <NavLink
              to={to}
              end={to !== "/orders"}
              // Re-tapping the current tab scrolls it to the top (and doesn't push a duplicate entry).
              onClick={(e) => {
                if (pathname === to) {
                  e.preventDefault();
                  scrollActiveScreenToTop();
                }
              }}
              className={({ isActive }) =>
                cn(
                  "relative flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors duration-(--dur-quick)",
                  isActive ? "text-primary" : "text-fg-2 active:text-fg",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative">
                    <Icon size={24} strokeWidth={isActive ? 2 : 1.75} fill={isActive ? "currentColor" : "none"} fillOpacity={isActive ? 0.14 : 0} aria-hidden />
                    {to === "/orders" && activeCount > 0 && (
                      <span aria-hidden className="absolute -right-1 -top-0.5 size-2.5 rounded-full bg-accent ring-2 ring-bg" />
                    )}
                  </span>
                  <span className="text-tab">
                    {label}
                    {to === "/orders" && activeCount > 0 && <span className="sr-only">, {activeCount} active</span>}
                  </span>
                  <span aria-hidden className={cn("size-1 rounded-full transition-opacity", isActive ? "bg-mark opacity-100" : "opacity-0")} />
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
