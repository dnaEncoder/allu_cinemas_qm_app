import { AnimatePresence, motion } from "motion/react";
import { BellRing, CircleCheck, CircleX, Inbox, Info, X } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { cn } from "@/lib/cn";
import { formatClock, formatINR } from "@/lib/format";
import { useCounter } from "../store";
import { formatTimer, stageLabel } from "../selectors";
import type { CounterToast } from "../types";

const TOAST_ICON = { neutral: Info, success: CircleCheck, notify: BellRing, new: Inbox, error: CircleX } as const;

/** Bottom-left stack. "notify" toasts quote the exact push the guest received. */
export function Toasts() {
  const toasts = useCounter((s) => s.toasts);
  const dismiss = useCounter((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed top-20 left-1/2 z-[60] flex w-[26rem] -translate-x-1/2 flex-col gap-2" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <ToastItem key={t.id} t={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastItem({ t, onDismiss }: { t: CounterToast; onDismiss: () => void }) {
  const Icon = TOAST_ICON[t.tone];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
      className="pointer-events-auto flex items-start gap-3 rounded-md border border-hairline bg-surface-raised p-3.5 shadow-float"
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full",
          t.tone === "success" && "bg-success-soft text-success",
          t.tone === "error" && "bg-danger-soft text-danger",
          (t.tone === "notify" || t.tone === "new") && "bg-accent text-on-accent",
          t.tone === "neutral" && "bg-tonal text-fg",
        )}
        aria-hidden
      >
        <Icon size={20} strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-label text-fg">{t.title}</p>
        {t.detail && <p className={cn("mt-0.5 text-caption text-fg-2", t.tone === "notify" && "text-fg")}>{t.tone === "notify" ? `“${t.detail}”` : t.detail}</p>}
      </div>
      {t.undo && (
        <button
          type="button"
          onClick={() => {
            t.undo?.();
            onDismiss();
          }}
          className="shrink-0 rounded-full px-3 py-1.5 text-label text-fg underline-offset-2 hover:bg-tonal"
        >
          Undo
        </button>
      )}
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 p-1 text-fg-3">
        <X size={16} strokeWidth={1.75} />
      </button>
    </motion.div>
  );
}

/** Finished and cancelled orders, newest first. */
export function HistoryPanel() {
  const open = useCounter((s) => s.historyOpen);
  const orders = useCounter((s) => s.orders);
  const { setHistoryOpen, select } = useCounter.getState();
  const list = orders
    .filter((o) => o.stage === "done" || o.stage === "cancelled")
    .sort((a, b) => (b.doneAt ?? b.cancelledAt ?? 0) - (a.doneAt ?? a.cancelledAt ?? 0));
  const revenue = list.filter((o) => o.stage === "done").reduce((s, o) => s + o.total, 0);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-30 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setHistoryOpen(false)} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Order history"
            className="fixed inset-y-0 right-0 z-40 flex w-[30rem] max-w-full flex-col bg-surface-raised shadow-float"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <header className="flex items-start justify-between border-b border-hairline px-6 pt-5 pb-4">
              <div>
                <h2 className="text-title-2 text-fg">This shift</h2>
                <p className="text-caption text-fg-2">
                  {list.filter((o) => o.stage === "done").length} served · <span className="price">{formatINR(revenue)}</span>
                </p>
              </div>
              <IconButton icon={X} label="Close" variant="tonal" onClick={() => setHistoryOpen(false)} />
            </header>
            <ul className="min-h-0 flex-1 divide-y divide-hairline overflow-y-auto px-6">
              {list.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryOpen(false);
                      select(o.id);
                    }}
                    className="flex w-full items-center gap-3 py-3 text-left"
                  >
                    <span className="w-14 text-headline text-fg">{o.token}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-label text-fg">{o.guest.name}</span>
                      <span className="block truncate text-caption text-fg-2">
                        {stageLabel(o)} · {formatClock(o.doneAt ?? o.cancelledAt ?? o.placedAt)}
                        {o.doneAt && ` · took ${formatTimer(o.doneAt - o.placedAt)}`}
                      </span>
                    </span>
                    {o.issue && <span className="rounded-full bg-danger-soft px-2 py-0.5 text-caption text-danger">Issue</span>}
                    <span className={cn("price text-label", o.stage === "cancelled" ? "text-fg-3 line-through" : "text-fg")}>{formatINR(o.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
