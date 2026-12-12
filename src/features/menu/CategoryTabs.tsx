import { useEffect, useRef, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import { emphasis } from "@/lib/motion";
import { useScrollContainer } from "@/components/ui/scroll-context";

import { sectionDomId, stuckBottom } from "./section-id";

/** Height of the NavBar row (h-13) the tabs stick under. */
const STICKY_TOP = "calc(52px + env(safe-area-inset-top))";

export interface CategoryTabsProps {
  items: { id: string; label: string }[];
}

/**
 * Sticky category tabs with scroll-spy and a sliding gold underline.
 * Tap → smooth-scroll to the section; scrolling → updates the active tab.
 */
export function CategoryTabs({ items }: CategoryTabsProps) {
  const scroller = useScrollContainer();
  const reduce = useReducedMotion();
  const bar = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const lock = useRef<string | null>(null);
  const lockTimer = useRef<number | undefined>(undefined);
  const [active, setActive] = useState(items[0]?.id);
  const [stuck, setStuck] = useState(false);
  const idsKey = items.map((i) => i.id).join("|");

  const recompute = useRef<() => void>(() => {});

  useEffect(() => {
    const el = scroller?.current;
    if (!el) return;
    const ids = idsKey.split("|");
    const compute = () => {
      const b = bar.current;
      if (!b) return;
      const cTop = el.getBoundingClientRect().top;
      setStuck(el.scrollTop > 0 && b.getBoundingClientRect().top - cTop <= parseFloat(getComputedStyle(b).top) + 0.5);
      if (lock.current) return;
      // A section becomes active once its heading reaches the upper quarter of the visible list.
      const line = cTop + stuckBottom(b) + Math.min(160, el.clientHeight * 0.22);
      let current = ids[0];
      for (const id of ids) {
        const s = document.getElementById(sectionDomId(id));
        if (s && s.getBoundingClientRect().top <= line) current = id;
      }
      if (el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2) current = ids[ids.length - 1];
      setActive(current);
    };
    const release = () => {
      if (!lock.current) return;
      lock.current = null;
      compute();
    };
    recompute.current = compute;
    const raf = requestAnimationFrame(compute);
    el.addEventListener("scroll", compute, { passive: true });
    el.addEventListener("scrollend", release);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", compute);
      el.removeEventListener("scrollend", release);
      window.clearTimeout(lockTimer.current);
    };
  }, [scroller, idsKey]);

  // Keep the active tab visible in the horizontal strip.
  useEffect(() => {
    const strip = list.current;
    const btn = strip?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    if (!strip || !btn) return;
    const left = btn.offsetLeft - (strip.clientWidth - btn.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: reduce ? "auto" : "smooth" });
  }, [active, reduce]);

  const go = (id: string) => {
    const el = scroller?.current;
    const section = document.getElementById(sectionDomId(id));
    if (!el || !section) return;
    const delta = section.getBoundingClientRect().top - el.getBoundingClientRect().top;
    const top = Math.max(0, el.scrollTop + delta - stuckBottom(bar.current) - 8);
    lock.current = id;
    setActive(id);
    el.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
    window.clearTimeout(lockTimer.current);
    lockTimer.current = window.setTimeout(() => {
      lock.current = null;
      recompute.current();
    }, 900);
    section.querySelector<HTMLElement>("[data-section-heading]")?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={bar}
      style={{ top: STICKY_TOP }}
      className={cn(
        "sticky z-20 border-b transition-[background-color,border-color] duration-(--dur-quick)",
        stuck ? "glass border-hairline" : "border-transparent bg-bg",
      )}
    >
      <nav aria-label="Menu sections">
        <LayoutGroup id="menu-tabs">
          <div ref={list} className="no-scrollbar flex gap-1 overflow-x-auto px-3 mask-r-from-[calc(100%-40px)] mask-r-to-100%">
            {items.map((it) => {
              const on = it.id === active;
              return (
                <button
                  key={it.id}
                  type="button"
                  data-tab={it.id}
                  onClick={() => go(it.id)}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "relative flex h-12 shrink-0 items-center whitespace-nowrap rounded-xs px-3 text-body font-semibold transition-colors duration-(--dur-quick)",
                    on ? "text-fg" : "text-fg-2 active:text-fg",
                  )}
                >
                  {it.label}
                  {on && (
                    <motion.span
                      layoutId="menu-tab-underline"
                      transition={emphasis}
                      aria-hidden
                      className="absolute inset-x-3 bottom-0 h-0.75 rounded-full bg-mark"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </nav>
    </div>
  );
}
