/* TopBar (plan §2.1): page title in Fraunces with a breadcrumb for sub-pages · Go to (⌘K) · theme ·
   LIVE pill · avatar. 56px, surface with a bottom hairline. */
import { Link, useLocation } from "react-router-dom";
import { ChevronRight, Moon, Search, Sun } from "lucide-react";
import { useGlobalSearch } from "../state/filters";
import { useAdminStore } from "../state/store";
import { useDisplay } from "../state/theme";
import { IconBtn, Kbd } from "../ui";
import { LivePill } from "./LivePill";
import { navItemFor } from "./nav";

export function TopBar({ onGoTo }: { onGoTo: () => void }) {
  const { pathname } = useLocation();
  const item = navItemFor(pathname);
  const search = useGlobalSearch();
  const theme = useDisplay((s) => s.theme);
  const toggleTheme = useDisplay((s) => s.toggleTheme);
  const isKit = pathname.startsWith("/admin/_kit");
  const rawSub = item ? decodeURIComponent(pathname.replace(/\/+$/, "").slice(item.path.length + 1)) : "";
  // Recipe detail routes carry a product id; show the item's name (discount codes read as they are).
  const productName = useAdminStore((st) => (item?.path === "/admin/recipes" && rawSub ? st.snapshot.catalog.find((c) => c.product.id === rawSub)?.product.name : undefined));
  const sub = productName ?? rawSub;
  const title = isKit ? "Chart & UI kit" : (item?.label ?? "Back Office");
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header className="sticky top-0 z-20 flex h-(--adm-topbar-h) items-center gap-4 border-b border-hairline bg-surface px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {sub && item ? (
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5">
            <Link to={`${item.path}${search}`} className="truncate text-title-3 text-fg-2 hover:text-fg">
              {item.label}
            </Link>
            <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-fg-3" aria-hidden />
            <h1 className="truncate text-title-3 text-fg">{sub}</h1>
          </nav>
        ) : (
          <h1 className="truncate text-title-3 text-fg">{title}</h1>
        )}
        {isKit && <span className="ml-1 rounded-full bg-tonal px-2 py-0.5 text-caption font-semibold text-fg-2">Dev only</span>}
      </div>

      <button
        type="button"
        onClick={onGoTo}
        className="flex h-9 w-64 items-center gap-2 rounded-full border border-hairline bg-surface-muted pr-1.5 pl-3 text-label text-fg-2 outline-none hover:bg-tonal focus-visible:ring-2 focus-visible:ring-focus"
        aria-label="Go to page, item, show or promo code"
      >
        <Search size={16} strokeWidth={1.75} aria-hidden />
        <span className="flex-1 text-left">Go to…</span>
        <Kbd>{mac ? "⌘K" : "Ctrl K"}</Kbd>
      </button>
      <IconBtn icon={theme === "lobby" ? Moon : Sun} label={theme === "lobby" ? "Switch to Auditorium (dark)" : "Switch to Lobby (light)"} onClick={toggleTheme} />
      <LivePill />
      <span className="flex size-8 items-center justify-center rounded-full bg-tonal text-caption font-semibold text-fg" title="Duty manager" aria-label="Signed in as duty manager">
        DM
      </span>
    </header>
  );
}
