/* Right-hand drawer (item, show, interval, discount editor). Portal, scrim, focus trap, Esc,
   focus returns to the opener, 180 ms slide that becomes a fade under reduced motion. */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Portal } from "./Portal";
import { focusables } from "./floating";
import { useLayer } from "./layers";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Plain-text accessible name when `title` is not a string. */
  label?: string;
  subtitle?: ReactNode;
  /** Leading visual in the header (poster, product image, icon well). */
  leading?: ReactNode;
  /** Header actions, left of the close button. */
  actions?: ReactNode;
  /** Under the title row (tabs, meta chips). */
  headerExtra?: ReactNode;
  footer?: ReactNode;
  width?: 480 | 560 | 640;
  children: ReactNode;
  /** Element to focus on open (default: the close button). */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
}

const W = { 480: "w-[30rem]", 560: "w-[35rem]", 640: "w-[40rem]" } as const;

function DrawerPanel({ onClose, title, label, subtitle, leading, actions, headerExtra, footer, width = 480, children, initialFocusRef }: Omit<DrawerProps, "open">) {
  const ref = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const layer = useLayer(true, ref);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => (initialFocusRef?.current ?? closeRef.current)?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(raf);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [initialFocusRef]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!layer.isTop()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab" && ref.current) {
        const list = focusables(ref.current);
        if (!list.length) return;
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, layer]);

  return (
    <div className="fixed inset-0 z-50">
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={onClose}
      />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={typeof title === "string" ? titleId : undefined}
        aria-label={typeof title === "string" ? undefined : label}
        initial={{ x: 32, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 32, opacity: 0 }}
        transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
        className={cn(
          "absolute inset-y-0 right-0 flex max-w-[calc(100vw-4rem)] flex-col border-l border-hairline bg-surface-raised shadow-float",
          W[width],
        )}
      >
        <header className="shrink-0 border-b border-hairline px-6 pt-5 pb-4">
          <div className="flex items-start gap-4">
            {leading && <div className="shrink-0">{leading}</div>}
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-title-3 text-fg">
                {title}
              </h2>
              {subtitle && <div className="mt-1 text-label font-medium text-fg-2">{subtitle}</div>}
            </div>
            <div className="-mt-1 -mr-2 flex shrink-0 items-center gap-1">
              {actions}
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="inline-flex size-9 items-center justify-center rounded-xs text-fg-2 hover:bg-tonal hover:text-fg"
              >
                <X size={20} strokeWidth={1.75} />
              </button>
            </div>
          </div>
          {headerExtra && <div className="mt-4">{headerExtra}</div>}
        </header>
        <div className="adm-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="shrink-0 border-t border-hairline px-6 py-4">{footer}</footer>}
      </motion.div>
    </div>
  );
}

export function Drawer({ open, ...rest }: DrawerProps) {
  return (
    <Portal>
      <AnimatePresence>{open && <DrawerPanel key="drawer" {...rest} />}</AnimatePresence>
    </Portal>
  );
}
