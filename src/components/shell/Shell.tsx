import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { standard } from "@/lib/motion";
import { useAppStore } from "@/store";
import { AppFrame } from "./AppFrame";
import { ThemeController } from "./ThemeController";
import { TabBar } from "./TabBar";
import { DockedSlot } from "./DockedSlot";
import { OrderWatcher } from "./OrderWatcher";
import { ReadyAlert } from "./ReadyAlert";
import { SheetHost } from "./SheetHost";
import { ToastHost } from "@/components/ui/ToastHost";
import { depthOf, isTabRoot, showsDockedSlot, showsTabBar } from "./route-config";
import { RouteFallback } from "./RouteFallback";
import { ErrorBoundary } from "./ErrorBoundary";
import { prefetchScreens, whenIdle } from "@/screens/loaders";
import { prefetchSheets } from "@/sheets/registry";

// Prototype-only controls: loaded the first time the panel opens.
const DemoPanel = lazy(() => import("./DemoPanel").then((m) => ({ default: m.DemoPanel })));

type Transition = { kind: "fade" | "push"; dir: 1 | -1 };

const variants = {
  initial: (t: Transition) => (t.kind === "fade" ? { opacity: 0, x: 0 } : { opacity: 0, x: 24 * t.dir }),
  animate: { opacity: 1, x: 0, transition: standard },
  exit: (t: Transition) =>
    t.kind === "fade" ? { opacity: 0, x: 0, transition: { duration: 0.18 } } : { opacity: 0, x: -8 * t.dir, transition: standard },
};

function transitionFor(from: string, to: string): Transition {
  if (isTabRoot(from) && isTabRoot(to)) return { kind: "fade", dir: 1 };
  return { kind: "push", dir: depthOf(to) < depthOf(from) ? -1 : 1 };
}

/** App shell: frame, theme, chrome, route transitions, global overlays and sheets. */
export function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const outlet = useOutlet();
  const onboarded = useAppStore((s) => s.onboarded);
  const setDemoOpen = useAppStore((s) => s.setDemoOpen);
  const demoOpen = useAppStore((s) => s.demoOpen);
  const [demoLoaded, setDemoLoaded] = useState(demoOpen);
  if (demoOpen && !demoLoaded) setDemoLoaded(true);
  const path = location.pathname;

  // After first paint, warm every route and sheet chunk so navigation never waits.
  useEffect(() => {
    whenIdle(() => {
      prefetchScreens();
      prefetchSheets();
    });
  }, []);

  const [prevPath, setPrevPath] = useState(path);
  const [transition, setTransition] = useState<Transition>({ kind: "fade", dir: 1 });
  if (prevPath !== path) {
    setTransition(transitionFor(prevPath, path));
    setPrevPath(path);
  }

  // ?demo opens the demo panel once, then drops the flag so a reload doesn't reopen it.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (!params.has("demo")) return;
    setDemoOpen(true);
    params.delete("demo");
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : "", hash: location.hash }, { replace: true });
  }, [location.search, location.pathname, location.hash, navigate, setDemoOpen]);

  if (!onboarded && path !== "/welcome") return <Navigate to="/welcome" replace />;

  const tabBar = showsTabBar(path);

  return (
    <AppFrame>
      <ThemeController />
      <OrderWatcher />
      <div className="absolute inset-0">
        <AnimatePresence initial={false} custom={transition}>
          <motion.div
            key={path}
            custom={transition}
            variants={variants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="absolute inset-0"
          >
            <ErrorBoundary resetKey={path}>
              <Suspense fallback={<RouteFallback path={path} />}>{outlet}</Suspense>
            </ErrorBoundary>
          </motion.div>
        </AnimatePresence>
      </div>
      <DockedSlot tabBar={tabBar} enabled={showsDockedSlot(path)} />
      {tabBar && <TabBar />}
      <ToastHost />
      <SheetHost />
      <ReadyAlert />
      {demoLoaded && (
        <Suspense fallback={null}>
          <DemoPanel />
        </Suspense>
      )}
    </AppFrame>
  );
}
