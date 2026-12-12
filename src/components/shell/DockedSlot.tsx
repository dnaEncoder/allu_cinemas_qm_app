import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { ChevronRight } from "lucide-react";
import { emphasis } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useCartCount, useCartTotals, useLiveOrder } from "@/store/hooks";
import { useFrameElement } from "./frame-context";
import { AnimatedPrice, NumberRoll } from "@/components/ui/NumberRoll";
import { Ticket } from "@/components/ui/Ticket";

const TAB_BAR = "64px";
const DOCK = "72px";

export interface DockedSlotProps {
  /** Tab bar is visible on this route. */
  tabBar: boolean;
  /** Docked slot is allowed on this route (tab screens). */
  enabled: boolean;
}

function CartBar() {
  const navigate = useNavigate();
  const count = useCartCount();
  const totals = useCartTotals();
  const bump = useAppStore((s) => s.cartBump);
  const [scope, animate] = useAnimate<HTMLButtonElement>();
  const lastBump = useRef(bump);

  useEffect(() => {
    if (bump !== lastBump.current && scope.current) {
      lastBump.current = bump;
      animate(scope.current, { scale: [1, 1.04, 1] }, { duration: 0.32, ease: [0.2, 0.8, 0.2, 1] });
    }
  }, [bump, animate, scope]);

  return (
    <button
      ref={scope}
      type="button"
      onClick={() => navigate("/cart")}
      aria-label={`View order: ${count} ${count === 1 ? "item" : "items"}, ${totals.subtotal} rupees`}
      className="flex h-14 w-full items-center justify-between rounded-md bg-accent px-5 text-on-accent shadow-float active:bg-accent-pressed"
    >
      <span className="flex items-center gap-1 text-headline">
        <NumberRoll value={count} /> {count === 1 ? "item" : "items"} ·
        <AnimatedPrice amount={totals.subtotal} className="price" />
      </span>
      <span className="flex items-center gap-0.5 text-label">
        View order <ChevronRight size={18} strokeWidth={2} aria-hidden />
      </span>
    </button>
  );
}

/**
 * Docked slot above the tab bar: the gold Cart bar (when the cart has items)
 * or the Live Order pill (compact ticket). Also publishes --chrome-bottom on the
 * frame so screens and toasts clear the bottom chrome.
 */
export function DockedSlot({ tabBar, enabled }: DockedSlotProps) {
  const frame = useFrameElement();
  const count = useCartCount();
  const live = useLiveOrder();
  const mode: "cart" | "live" | null = !enabled ? null : count > 0 ? "cart" : live ? "live" : null;

  useEffect(() => {
    if (!frame) return;
    const parts = ["env(safe-area-inset-bottom)"];
    if (tabBar) parts.push(TAB_BAR);
    if (mode) parts.push(DOCK);
    frame.style.setProperty("--chrome-bottom", `calc(${parts.join(" + ")})`);
  }, [frame, tabBar, mode]);

  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-30 px-3"
      style={{ bottom: `calc(${tabBar ? TAB_BAR : "0px"} + env(safe-area-inset-bottom) + 8px)` }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {mode === "cart" && (
          <motion.div key="cart" className="pointer-events-auto" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={emphasis}>
            <CartBar />
          </motion.div>
        )}
        {mode === "live" && live && (
          <motion.div key="live" className="pointer-events-auto" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={emphasis}>
            <Ticket order={live} variant="compact" to={`/orders/${live.id}`} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
