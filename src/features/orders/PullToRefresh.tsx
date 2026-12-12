import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { RefreshCw } from "lucide-react";
import { emphasis } from "@/lib/motion";
import { formatClock } from "@/lib/format";
import { getNow } from "@/store";
import { useScrollContainer } from "@/components/ui/scroll-context";

const THRESHOLD = 72;
const MAX = 120;
const HOLD = 56;

/** Rubber-band: resistance grows the further you pull. */
function rubber(dy: number): number {
  return Math.min(MAX, dy * 0.5);
}

export interface PullToRefreshProps {
  onRefresh: () => Promise<unknown>;
  children: ReactNode;
  /** Screen-reader text once a refresh completes. */
  doneLabel?: string;
}

/**
 * Pull-to-refresh for the enclosing <Screen>'s scroller. Only engages when the
 * list is scrolled to the top and the gesture is downward, so normal scrolling
 * is never blocked. The list drags with rubber-band resistance (a motion value),
 * the arrow rotates with the pull, and it springs back when the fetch resolves.
 */
export function PullToRefresh({ onRefresh, children, doneLabel = "Updated" }: PullToRefreshProps) {
  const scroller = useScrollContainer();
  const y = useMotionValue(0);
  const rotate = useTransform(y, [0, THRESHOLD], [0, 270]);
  const opacity = useTransform(y, [8, THRESHOLD * 0.6], [0, 1]);
  const scale = useTransform(y, [0, THRESHOLD], [0.6, 1]);
  const [refreshing, setRefreshing] = useState(false);
  const [armed, setArmed] = useState(false);
  const [announce, setAnnounce] = useState("");
  const busy = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  useEffect(() => {
    onRefreshRef.current = onRefresh;
  });

  useEffect(() => {
    const el = scroller?.current;
    if (!el) return;
    let startY: number | null = null;
    let pulling = false;
    let pointerId: number | null = null;

    const begin = (clientY: number) => {
      if (busy.current || el.scrollTop > 0) return;
      startY = clientY;
      pulling = false;
    };
    const move = (clientY: number, prevent: () => void) => {
      if (startY == null) return;
      const dy = clientY - startY;
      if (!pulling) {
        if (dy > 6 && el.scrollTop <= 0) {
          pulling = true;
          el.style.userSelect = "none";
          window.getSelection()?.removeAllRanges();
        }
        else if (dy < 0) {
          startY = null;
          return;
        } else return;
      }
      prevent();
      const v = rubber(Math.max(0, dy));
      y.set(v);
      setArmed(v >= THRESHOLD);
    };
    const end = async () => {
      if (startY == null) return;
      startY = null;
      if (!pulling) return;
      pulling = false;
      el.style.userSelect = "";
      // Swallow the click that follows a mouse drag so a pull never opens a row.
      const swallow = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      el.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => el.removeEventListener("click", swallow, { capture: true }), 0);
      const v = y.get();
      if (v >= THRESHOLD) {
        busy.current = true;
        setRefreshing(true);
        animate(y, HOLD, emphasis);
        try {
          await onRefreshRef.current();
        } finally {
          setRefreshing(false);
          setArmed(false);
          setAnnounce(`${doneLabel} ${formatClock(getNow())}`);
          animate(y, 0, emphasis);
          busy.current = false;
        }
      } else {
        setArmed(false);
        animate(y, 0, emphasis);
      }
    };

    const onTouchStart = (e: TouchEvent) => begin(e.touches[0].clientY);
    const onTouchMove = (e: TouchEvent) => move(e.touches[0].clientY, () => e.cancelable && e.preventDefault());
    const onTouchEnd = () => void end();
    // Mouse/pen (desktop preview): drag with the pointer.
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      pointerId = e.pointerId;
      begin(e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      move(e.clientY, () => e.preventDefault());
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      void end();
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    el.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [scroller, y, doneLabel]);

  return (
    <div className="relative">
      <motion.div
        aria-hidden
        style={{ opacity, height: y }}
        className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center"
      >
        <motion.span
          style={{ scale }}
          className={
            "flex size-9 items-center justify-center rounded-full border border-hairline bg-surface-raised shadow-float " +
            (armed || refreshing ? "text-fg" : "text-fg-2")
          }
        >
          <motion.span style={refreshing ? undefined : { rotate }} className={refreshing ? "flex animate-spin" : "flex"}>
            <RefreshCw size={16} strokeWidth={2} />
          </motion.span>
        </motion.span>
      </motion.div>
      <span className="sr-only" role="status" aria-live="polite">
        {refreshing ? "Refreshing orders" : announce}
      </span>
      <motion.div style={{ y }}>{children}</motion.div>
    </div>
  );
}
