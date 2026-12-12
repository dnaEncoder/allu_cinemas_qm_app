import { useLayoutEffect, useState, type RefObject } from "react";
import { useLocation } from "react-router-dom";
import { isTabRoot } from "@/components/shell/route-config";

/** Scroll offsets per history entry (back/forward) and per tab root (tab switches). Session-only. */
const byEntry = new Map<string, number>();
const byTab = new Map<string, number>();

/**
 * Scroll memory for a <Screen>'s scroll container:
 * - Tab roots come back where you left them when you switch tabs.
 * - Any screen restores its offset on browser/in-app Back (same history entry).
 * - Everything else starts at the top.
 * Content that loads late (skeletons) is handled by retrying each frame until the page
 * is tall enough, for up to ~1.5s or until the user scrolls themselves.
 */
export function useScrollMemory(ref: RefObject<HTMLElement | null>) {
  const location = useLocation();
  // Freeze the entry this screen was mounted for (the exiting screen keeps its own).
  const [entry] = useState(() => ({ key: location.key, path: location.pathname }));

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tab = isTabRoot(entry.path);
    const target = byEntry.get(entry.key) ?? (tab ? byTab.get(entry.path) : undefined) ?? 0;

    // Late content (skeletons, lazy images) may not be tall enough yet: keep trying each frame
    // for up to 1.5s, until the offset sticks or the guest scrolls themselves.
    let settled = target === 0;
    let raf = 0;
    const started = performance.now();
    const tryRestore = () => {
      if (settled) return;
      el.scrollTop = target;
      if (Math.abs(el.scrollTop - target) < 2 || performance.now() - started > 1500) settled = true;
      else raf = requestAnimationFrame(tryRestore);
    };
    tryRestore();
    const userScrolled = () => {
      settled = true;
    };

    const save = () => {
      if (!settled) return; // our own restore attempts aren't the guest's position
      byEntry.set(entry.key, el.scrollTop);
      if (tab) byTab.set(entry.path, el.scrollTop);
    };
    el.addEventListener("scroll", save, { passive: true });
    el.addEventListener("wheel", userScrolled, { passive: true, once: true });
    el.addEventListener("touchstart", userScrolled, { passive: true, once: true });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", save);
      el.removeEventListener("wheel", userScrolled);
      el.removeEventListener("touchstart", userScrolled);
    };
  }, [ref, entry]);
}

/** Tapping the active tab: scroll its screen back to the top. */
export function scrollActiveScreenToTop() {
  const main = document.querySelector<HTMLElement>("[data-app-frame] main[data-screen]");
  main?.scrollTo({ top: 0, behavior: "smooth" });
}
