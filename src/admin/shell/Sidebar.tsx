/* Sidebar (plan §2.1): 232px, collapsible to a 64px icon rail with `[`. bg-bg-grouped with a right
   hairline, never navy. Active item: tonal pill, weight 600, a 3px gold mark bar at the left edge. */
import { useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import logoSrc from "@/assets/allu-movies-logo.svg";
import { cn } from "@/lib/cn";
import { useAlerts } from "../metrics/alerts";
import { useGlobalSearch } from "../state/filters";
import { useDisplay } from "../state/theme";
import { Badge, IconBtn, Tooltip } from "../ui";
import { NAV, navItemFor, type NavItem } from "./nav";
import { SourceDots } from "./SourceDots";

export function Sidebar() {
  const collapsed = useDisplay((s) => s.sidebarCollapsed);
  const toggle = useDisplay((s) => s.toggleSidebar);
  const search = useGlobalSearch();
  const { pathname } = useLocation();
  const active = navItemFor(pathname);
  const alerts = useAlerts();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <aside
      aria-label="Back office"
      className={cn(
        "fixed inset-y-0 left-0 z-30 flex flex-col border-r border-hairline bg-bg-grouped transition-[width] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "w-(--adm-rail-w)" : "w-(--adm-sidebar-w)",
      )}
    >
      <div className={cn("flex h-(--adm-topbar-h) shrink-0 items-center gap-2.5 border-b border-hairline", collapsed ? "justify-center px-0" : "px-4")}>
        {collapsed ? (
          <span className="flex size-9 items-center justify-center rounded-full bg-tonal text-title-3 text-fg" aria-label="Allu Cinemas Back Office">
            A
          </span>
        ) : (
          <>
            <img src={logoSrc} alt="Allu Cinemas" className="h-6 w-auto select-none" draggable={false} />
            <span className="h-6 w-px bg-hairline" aria-hidden />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-label font-semibold text-fg">Back Office</p>
              <p className="truncate text-caption text-fg-2">Kokapet</p>
            </div>
          </>
        )}
      </div>

      <nav className="adm-scroll flex-1 overflow-y-auto overflow-x-hidden px-2 py-3" aria-label="Pages">
        {NAV.map((g, gi) => (
          <div key={gi} className={cn(gi > 0 && "mt-4", g.label == null && "mt-3 border-t border-hairline pt-3")}>
            {g.label && !collapsed && <p className="mb-1 px-3 text-overline text-fg-3">{g.label}</p>}
            {g.label && collapsed && gi > 0 && <div className="mx-3 mb-2 border-t border-hairline" aria-hidden />}
            <ul className="space-y-0.5">
              {g.items.map((it) => (
                <li key={it.path}>
                  <NavRow item={it} active={active?.path === it.path} collapsed={collapsed} search={search} count={it.path === "/admin/alerts" ? alerts.length : undefined} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("flex shrink-0 items-center border-t border-hairline py-3", collapsed ? "flex-col gap-3 px-0" : "justify-between gap-2 pr-2 pl-4")}>
        <SourceDots collapsed={collapsed} />
        <IconBtn icon={collapsed ? PanelLeftOpen : PanelLeftClose} label={collapsed ? "Expand sidebar ( [ )" : "Collapse sidebar ( [ )"} size="sm" onClick={toggle} />
      </div>
    </aside>
  );
}

function NavRow({ item, active, collapsed, search, count }: { item: NavItem; active: boolean; collapsed: boolean; search: string; count?: number }) {
  const Icon = item.icon;
  const link = (
    <NavLink
      to={`${item.path}${search}`}
      end={item.path === "/admin"}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-9 items-center gap-3 rounded-full text-label outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus",
        collapsed ? "mx-auto w-11 justify-center" : "px-3",
        active ? "bg-tonal font-semibold text-fg" : "text-fg-2 hover:bg-tonal hover:text-fg",
      )}
    >
      {active && <span aria-hidden className={cn("absolute top-1.5 bottom-1.5 w-[3px] rounded-full bg-mark", collapsed ? "-left-1.5" : "-left-2")} />}
      <Icon size={20} strokeWidth={1.75} className="shrink-0" aria-hidden />
      {!collapsed && (
        <span className="min-w-0 flex-1 truncate" title={item.short ? item.label : undefined}>
          {item.short ?? item.label}
        </span>
      )}
      {!collapsed && count != null && count > 0 && (
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-soft px-1.5 text-caption font-semibold text-danger tnum" aria-label={`${count} open alerts`}>
          {count}
        </span>
      )}
      {collapsed && count != null && count > 0 && <span aria-label={`${count} open alerts`} className="absolute top-1.5 right-2 size-2 rounded-full bg-danger" />}
      {!collapsed && item.tag === "cv" && <Badge tone="outline" dashed>CV preview</Badge>}
      {!collapsed && item.tag === "soon" && <Badge tone="neutral">Soon</Badge>}
    </NavLink>
  );
  if (!collapsed) return link;
  return (
    <Tooltip content={`${item.label}${count ? ` · ${count} open` : ""}${item.tag === "soon" ? " · Soon" : item.tag === "cv" ? " · CV preview" : ""}`} placement="right" delay={150}>
      {link}
    </Tooltip>
  );
}
