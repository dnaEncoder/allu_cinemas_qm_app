/* Back office (/admin): the shell, the data context and the route table (plan §2).
   - Owns document[data-theme] while mounted and restores it on unmount (the counter's handover).
   - Builds the dataset for (seed, trading day of the app clock) and the metric context for the store
     revision; pages read both through metrics/hooks.
   - Pages are lazy imports of fixed paths, so streams never edit this file. */
import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { cn } from "@/lib/cn";
import { getDataset } from "./data/dataset";
import { checkInvariants } from "./data/invariants";
import { compareFilters, compareLabel } from "./metrics/compare";
import { buildCtx } from "./metrics/context";
import { AdminDataProvider, type AdminData } from "./metrics/hooks";
import type { Filters } from "./metrics/types";
import { TICK_MS, parseNowParam, tradingIsoOf, useClock } from "./state/clock";
import { FILTERS_STORAGE_KEY, GLOBAL_KEYS, globalSearchOf, resolveGrain, resolveRange, useGlobalParams } from "./state/filters";
import { useStoreSnapshot } from "./state/store";
import { useDisplay } from "./state/theme";
import { PageSkeleton, ToastHost } from "./ui";
import { FilterBar } from "./shell/FilterBar";
import { GoToPalette } from "./shell/GoToPalette";
import { useGoToHotkey } from "./shell/hotkeys";
import { Sidebar } from "./shell/Sidebar";
import { TopBar } from "./shell/TopBar";
import { navItemFor } from "./shell/nav";
import "./admin.css";

const OverviewPage = lazy(() => import("./pages/overview/OverviewPage"));
const AlertsPage = lazy(() => import("./pages/alerts/AlertsPage"));
const SalesPage = lazy(() => import("./pages/sales/SalesPage"));
const OperationsPage = lazy(() => import("./pages/operations/OperationsPage"));
const FootfallPage = lazy(() => import("./pages/footfall/FootfallPage"));
const GuestsPage = lazy(() => import("./pages/guests/GuestsPage"));
const ExplorePage = lazy(() => import("./pages/explore/ExplorePage"));
const MenuPage = lazy(() => import("./pages/menu/MenuPage"));
const DiscountsPage = lazy(() => import("./pages/discounts/DiscountsPage"));
const DiscountDetailPage = lazy(() => import("./pages/discounts/DiscountDetailPage"));
const ShowsPage = lazy(() => import("./pages/shows/ShowsPage"));
const RecipesPage = lazy(() => import("./pages/recipes/RecipesPage"));
const RecipeDetailPage = lazy(() => import("./pages/recipes/RecipeDetailPage"));
const InventoryPage = lazy(() => import("./pages/inventory/InventoryPage"));
const SettingsPage = lazy(() => import("./pages/settings/SettingsPage"));
const KitPage = lazy(() => import("./kit/KitPage"));

/* ---------------- theme ownership ---------------- */

function useThemeOwnership() {
  const theme = useDisplay((s) => s.theme);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const prev = root.dataset.theme;
    root.dataset.theme = theme;
    return () => {
      if (prev) root.dataset.theme = prev;
      else delete root.dataset.theme;
    };
  }, [theme]);
}

/* ---------------- filters ↔ sessionStorage ---------------- */

function useFilterPersistence() {
  const location = useLocation();
  const navigate = useNavigate();
  const restored = useRef(false);
  useLayoutEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const sp = new URLSearchParams(location.search);
    if (GLOBAL_KEYS.some((k) => sp.has(k))) return;
    try {
      const saved = sessionStorage.getItem(FILTERS_STORAGE_KEY);
      if (saved && saved.startsWith("?") && saved.length > 1) {
        const merged = new URLSearchParams(saved);
        for (const [k, v] of sp) if (!merged.has(k)) merged.set(k, v);
        navigate({ pathname: location.pathname, search: `?${merged.toString()}` }, { replace: true });
      }
    } catch {
      /* private mode */
    }
  }, [location, navigate]);
  useEffect(() => {
    try {
      sessionStorage.setItem(FILTERS_STORAGE_KEY, globalSearchOf(new URLSearchParams(location.search)));
    } catch {
      /* private mode */
    }
  }, [location.search]);
}

/* ---------------- data context ---------------- */

function useAdminDataValue(): AdminData {
  const [params] = useGlobalParams();
  const fixed = parseNowParam(params.now);
  const offset = useClock((s) => s.offsetMs);
  const [wall, setWall] = useState(() => Math.floor(Date.now() / TICK_MS) * TICK_MS);
  useLayoutEffect(() => useClock.getState().setFixed(fixed), [fixed]);
  useEffect(() => {
    if (fixed != null) return;
    const id = window.setInterval(() => setWall(Math.floor(Date.now() / TICK_MS) * TICK_MS), TICK_MS);
    return () => window.clearInterval(id);
  }, [fixed]);
  const now = (fixed ?? wall) + offset;
  const todayIso = tradingIsoOf(now);
  const ds = useMemo(() => getDataset(params.seed, todayIso), [params.seed, todayIso]);
  const snapshot = useStoreSnapshot();
  const ctx = useMemo(() => buildCtx(ds, snapshot, now), [ds, snapshot, now]);
  const range = useMemo(() => resolveRange(params.r, ds.days, ds.today), [params.r, ds]);
  const filters = useMemo<Filters>(() => ({ from: range.from, to: range.to, screens: params.s, movies: params.m, channels: params.ch }), [range.from, range.to, params.s, params.m, params.ch]);
  const compare = useMemo(() => compareFilters(filters, params.c, ds, ctx.nowMin), [filters, params.c, ds, ctx.nowMin]);
  return useMemo<AdminData>(
    () => ({
      ds,
      ctx,
      params,
      range,
      filters,
      compareMode: params.c,
      compare,
      compareLabel: compare ? compareLabel(filters, params.c, ds) : null,
      grain: resolveGrain(params.g, range.from, range.to),
      now,
      isLive: range.to >= ds.today,
      stale: false,
    }),
    [ds, ctx, params, range, filters, compare, now],
  );
}

/* ---------------- shell ---------------- */

export function AdminApp() {
  useThemeOwnership();
  useFilterPersistence();
  const density = useDisplay((s) => s.density);
  const collapsed = useDisplay((s) => s.sidebarCollapsed);
  const value = useAdminDataValue();
  const deferred = useDeferredValue(value);
  const data = useMemo(() => (deferred === value ? value : { ...deferred, stale: true }), [deferred, value]);
  const { pathname } = useLocation();
  const item = navItemFor(pathname);
  const isKit = pathname.startsWith("/admin/_kit");
  const [goto, setGoto] = useState(false);
  const openGoto = useCallback(() => setGoto(true), []);
  useGoToHotkey(openGoto);

  // Dev: invariants on boot, as a console table (plan §6.5).
  const checked = useRef<string | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV || checked.current === value.ds.id) return;
    checked.current = value.ds.id;
    const id = window.setTimeout(() => {
      const r = checkInvariants(value.ds, value.ctx);
      const failed = r.filter((x) => !x.ok);
      if (failed.length) console.table(failed);
      else console.info(`[admin] ${r.length} dataset invariants pass (${value.ds.id}, built in ${Math.round(value.ds.buildMs)} ms)`);
    }, 1500);
    return () => window.clearTimeout(id);
  }, [value.ds, value.ctx]);

  useEffect(() => {
    document.title = `${isKit ? "Kit" : (item?.label ?? "Back Office")} · CineFlow Back Office`;
  }, [item, isKit]);

  return (
    <MotionConfig reducedMotion="user">
      <AdminDataProvider value={data}>
        <div
          className="adm-root min-h-dvh min-w-[80rem] bg-bg text-fg"
          data-density={density}
          style={{ ["--adm-toast-left" as string]: `calc(${collapsed ? "var(--adm-rail-w)" : "var(--adm-sidebar-w)"} + 1.5rem)` }}
        >
          <Sidebar />
          <div className={cn("flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200 ease-out motion-reduce:transition-none", collapsed ? "pl-(--adm-rail-w)" : "pl-(--adm-sidebar-w)")}>
            <TopBar onGoTo={openGoto} />
            {!isKit && item && <FilterBar mode={item.filter} />}
            <main className={cn("mx-auto w-full max-w-[105rem] flex-1 px-6 pt-6 pb-16", data.stale && "adm-anim adm-stale")} aria-busy={data.stale}>
              <Suspense fallback={<PageSkeleton />}>
                <Routes>
                  <Route index element={<OverviewPage />} />
                  <Route path="alerts" element={<AlertsPage />} />
                  <Route path="sales" element={<SalesPage />} />
                  <Route path="operations" element={<OperationsPage />} />
                  <Route path="footfall" element={<FootfallPage />} />
                  <Route path="guests" element={<GuestsPage />} />
                  <Route path="explore" element={<ExplorePage />} />
                  <Route path="menu" element={<MenuPage />} />
                  <Route path="discounts" element={<DiscountsPage />} />
                  <Route path="discounts/:code" element={<DiscountDetailPage />} />
                  <Route path="shows" element={<ShowsPage />} />
                  <Route path="recipes" element={<RecipesPage />} />
                  <Route path="recipes/:productId" element={<RecipeDetailPage />} />
                  <Route path="inventory" element={<InventoryPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="_kit" element={<KitPage />} />
                  <Route path="*" element={<Navigate to="/admin" replace />} />
                </Routes>
              </Suspense>
            </main>
          </div>
          <GoToPalette open={goto} onClose={() => setGoto(false)} />
          <ToastHost />
        </div>
      </AdminDataProvider>
    </MotionConfig>
  );
}

export default AdminApp;
