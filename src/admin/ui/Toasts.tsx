/* Toast host: reads the admin toast queue (state/toast.ts). Bottom-left of the content area
   (left edge = var(--adm-toast-left), which the shell sets beside the sidebar). Auto-dismiss
   (paused on hover or focus), Undo action, polite live region. */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, CircleX, Info, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useToasts, type AdminToast } from "../state/toast";
import { Portal } from "./Portal";

const ICON = {
  neutral: { icon: Info, cls: "text-fg-2" },
  success: { icon: CircleCheck, cls: "text-success" },
  error: { icon: CircleX, cls: "text-danger" },
} as const;

function ToastItem({ t }: { t: AdminToast }) {
  const dismiss = useToasts((s) => s.dismiss);
  const [paused, setPaused] = useState(false);
  const left = useRef(t.durationMs ?? (t.action ? 8000 : 5000));
  const started = useRef(0);

  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    const timer = setTimeout(() => dismiss(t.id), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(1200, left.current - (Date.now() - started.current));
    };
  }, [paused, dismiss, t.id]);

  const I = ICON[t.tone];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8, transition: { duration: 0.14 } }}
      transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="pointer-events-auto flex w-[26rem] max-w-[calc(100vw-2rem)] items-start gap-3 rounded-sm border border-hairline bg-surface-raised py-3 pr-2 pl-4 shadow-float"
    >
      <I.icon size={20} strokeWidth={1.75} aria-hidden className={cn("mt-px shrink-0", I.cls)} />
      <div className="min-w-0 flex-1 py-px">
        <p className="text-label text-fg">{t.title}</p>
        {t.detail && <p className="mt-0.5 text-caption text-fg-2">{t.detail}</p>}
      </div>
      {t.action && (
        <button
          type="button"
          onClick={() => {
            t.action?.onAction();
            dismiss(t.id);
          }}
          className="inline-flex h-8 shrink-0 items-center rounded-full px-3 text-label font-semibold text-fg bg-tonal hover:bg-tonal-strong"
        >
          {t.action.label}
        </button>
      )}
      <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-fg-2 hover:bg-tonal">
        <X size={16} strokeWidth={1.75} />
      </button>
    </motion.div>
  );
}

export function ToastHost() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <Portal>
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed bottom-6 z-80 flex flex-col items-start gap-2"
        style={{ left: "var(--adm-toast-left, 1.5rem)" }}
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <ToastItem key={t.id} t={t} />
          ))}
        </AnimatePresence>
      </div>
    </Portal>
  );
}
