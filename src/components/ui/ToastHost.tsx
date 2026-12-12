import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { cn } from "@/lib/cn";
import { emphasis } from "@/lib/motion";
import { useAppStore } from "@/store";
import type { Toast } from "@/store/types";

const ICON = { neutral: Info, success: CircleCheck, error: CircleAlert };

function ToastView({ toast }: { toast: Toast }) {
  const dismiss = useAppStore((s) => s.dismissToast);
  useEffect(() => {
    const t = setTimeout(() => dismiss(toast.id), toast.durationMs);
    return () => clearTimeout(t);
  }, [toast.id, toast.durationMs, dismiss]);
  const Icon = ICON[toast.tone];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
      transition={emphasis}
      className="pointer-events-auto flex min-h-12 w-full items-center gap-3 rounded-md border border-hairline bg-surface-raised py-2 pl-4 pr-2 text-fg shadow-float"
    >
      <Icon
        size={20}
        strokeWidth={1.75}
        aria-hidden
        className={cn("shrink-0", toast.tone === "success" && "text-success", toast.tone === "error" && "text-danger", toast.tone === "neutral" && "text-mark")}
      />
      <p className="flex-1 py-1 text-label font-medium">{toast.message}</p>
      {toast.action ? (
        <button
          type="button"
          onClick={() => {
            toast.action?.onAction();
            dismiss(toast.id);
          }}
          className="h-11 shrink-0 rounded-sm px-3 text-label text-fg underline-offset-2 active:bg-tonal"
        >
          {toast.action.label}
        </button>
      ) : (
        <span className="w-2" />
      )}
    </motion.div>
  );
}

/**
 * Bottom toast host, above the docked slot (var(--chrome-bottom)) and any Screen footer.
 * While a sheet is open, the sheet publishes --toast-bottom so toasts clear its sticky footer.
 * Shows the queue head; next toast appears when it is dismissed.
 */
export function ToastHost() {
  const toasts = useAppStore((s) => s.toasts);
  const head = toasts[0];
  return (
    <div
      role="status"
      data-toast-host
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 z-[60] flex justify-center px-4 bottom-[var(--toast-bottom,calc(var(--chrome-bottom)+var(--screen-footer,0px)+12px))] transition-[bottom] duration-(--dur-standard)"
    >
      <AnimatePresence mode="wait">{head && <ToastView key={head.id} toast={head} />}</AnimatePresence>
    </div>
  );
}
