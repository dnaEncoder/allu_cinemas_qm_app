import { useState, type ReactNode } from "react";
import { FrameContext } from "./frame-context";

/**
 * Phone frame on desktop (≥640px: 430×844, rounded, bezel ring), full-bleed on
 * mobile. The frame is the positioning + portal root for sheets, toasts and
 * overlays. Safe areas are handled by NavBar (top) and TabBar/Screen footers (bottom).
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-bg sm:bg-backdrop sm:py-8">
      <div
        ref={setFrame}
        data-app-frame
        className="relative isolate h-dvh w-full max-w-[430px] overflow-hidden bg-bg text-fg transition-colors duration-(--dur-standard) sm:h-[844px] sm:max-h-[calc(100dvh-64px)] sm:rounded-[44px] sm:shadow-float sm:ring-[10px] sm:ring-(--frame-ring)"
      >
        <FrameContext.Provider value={frame}>{children}</FrameContext.Provider>
      </div>
    </div>
  );
}
