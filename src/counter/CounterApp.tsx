/* Counter dashboard (/counter): the staff side of CineFlow.
   Runs full-screen on a landscape tablet or desktop at the counter, outside the phone frame.
   UI exploration: in-memory mock orders, simulated arrivals from the app. */
import { useEffect } from "react";
import { MotionConfig } from "motion/react";
import { primeAudioOnFirstGesture } from "@/lib/chime";
import { useCounter } from "./store";
import { useTick } from "./selectors";
import { FilterBar, ShowStrip, TopBar } from "./components/TopBar";
import { Board } from "./components/Board";
import { Rail } from "./components/Rail";
import { OrderDrawer } from "./components/OrderDrawer";
import { ScanDialog } from "./components/ScanDialog";
import { HistoryPanel, Toasts } from "./components/Overlays";

export function CounterApp() {
  const now = useTick(1000);
  const theme = useCounter((s) => s.theme);

  useEffect(() => {
    useCounter.getState().tick(now);
  }, [now]);

  useEffect(() => primeAudioOnFirstGesture(), []);

  // Own the document theme while mounted; give it back on the way out.
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.dataset.theme;
    root.dataset.theme = theme;
    document.title = "Counter · CineFlow";
    return () => {
      if (prev) root.dataset.theme = prev;
    };
  }, [theme]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-dvh min-w-[64rem] flex-col overflow-hidden bg-bg text-fg">
        <TopBar now={now} />
        <div className="flex min-h-0 flex-1">
          <main className="flex min-w-0 flex-1 flex-col">
            <ShowStrip now={now} />
            <FilterBar />
            <Board now={now} />
          </main>
          <Rail now={now} />
        </div>
      </div>
      <OrderDrawer now={now} />
      <ScanDialog />
      <HistoryPanel />
      <Toasts />
    </MotionConfig>
  );
}

export default CounterApp;
