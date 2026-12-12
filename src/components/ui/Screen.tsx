import { useEffect, useId, useRef, type ReactNode } from "react";
import { useFrameElement } from "@/components/shell/frame-context";
import { cn } from "@/lib/cn";
import { ScrollContainerContext } from "./scroll-context";
import { useScrollMemory } from "./scroll-memory";

export interface ScreenProps {
  children: ReactNode;
  /** Sticky bottom bar for task flows (Cart "Pay", QR actions). Glass, hairline, safe-area aware. */
  footer?: ReactNode;
  /** bg (default) or grouped (ivory-100 in Lobby) */
  background?: "bg" | "grouped";
  className?: string;
  /** Accessible name for the main region (defaults to none; NavBar provides the h1). */
  label?: string;
}

/**
 * Every route renders inside <Screen>. It owns the scroll container (so route
 * transitions don't share scroll), provides it to <NavBar>, and pads the
 * bottom for the tab bar + docked slot (var(--chrome-bottom), set by the shell).
 */
export function Screen({ children, footer, background = "bg", className, label }: ScreenProps) {
  const ref = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const frame = useFrameElement();
  const ownerId = useId();
  const hasFooter = !!footer;
  useScrollMemory(ref);

  // Publish the sticky footer's height as --screen-footer so toasts sit above it.
  useEffect(() => {
    const el = footerRef.current;
    if (!frame || !el || !hasFooter) return;
    const publish = () => {
      frame.setAttribute("data-screen-footer", ownerId);
      frame.style.setProperty("--screen-footer", `${el.offsetHeight}px`);
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (frame.getAttribute("data-screen-footer") === ownerId) {
        frame.style.removeProperty("--screen-footer");
        frame.removeAttribute("data-screen-footer");
      }
    };
  }, [frame, hasFooter, ownerId]);

  return (
    <ScrollContainerContext.Provider value={ref}>
      <div className={cn("absolute inset-0 flex flex-col", background === "grouped" ? "bg-bg-grouped" : "bg-bg")}>
        <main
          ref={ref}
          data-screen
          aria-label={label}
          className={cn(
            "relative flex-1 overflow-y-auto overscroll-contain no-scrollbar",
            footer ? "pb-6" : "pb-[calc(var(--chrome-bottom)+24px)]",
            className,
          )}
        >
          {children}
        </main>
        {footer && (
          <div ref={footerRef} className="relative z-20 shrink-0 border-t border-hairline glass px-5 pt-3 pb-[max(env(safe-area-inset-bottom),16px)]">
            {footer}
          </div>
        )}
      </div>
    </ScrollContainerContext.Provider>
  );
}
