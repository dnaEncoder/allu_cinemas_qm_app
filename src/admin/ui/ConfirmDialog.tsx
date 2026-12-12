/* Modal confirm (e.g. "Reset demo data", "Save below cost?"). Focuses Cancel for destructive
   actions so Enter never destroys by accident. */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { Portal } from "./Portal";
import { focusables } from "./floating";
import { useLayer } from "./layers";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

function DialogBody({ title, body, confirmLabel = "Confirm", cancelLabel = "Cancel", destructive, onConfirm, onCancel, children }: Omit<ConfirmDialogProps, "open">) {
  const ref = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const okRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const bodyId = useId();
  const layer = useLayer(true, ref);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => (destructive ? cancelRef : okRef).current?.focus());
    return () => {
      cancelAnimationFrame(raf);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [destructive]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!layer.isTop()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      } else if (e.key === "Tab" && ref.current) {
        const list = focusables(ref.current);
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel, layer]);

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-6">
      <motion.div aria-hidden className="absolute inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onCancel} />
      <motion.div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={body ? bodyId : undefined}
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative w-full max-w-md rounded-md border border-hairline bg-surface-raised p-6 shadow-float"
      >
        <div className="flex items-start gap-3">
          {destructive && (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
              <TriangleAlert size={20} strokeWidth={1.75} aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <h2 id={titleId} className="text-headline text-fg">
              {title}
            </h2>
            {body && (
              <div id={bodyId} className="mt-1.5 text-body text-fg-2">
                {body}
              </div>
            )}
          </div>
        </div>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} className="inline-flex h-9 items-center rounded-full border border-hairline px-4 text-label text-fg hover:bg-tonal">
            {cancelLabel}
          </button>
          <button
            ref={okRef}
            type="button"
            onClick={onConfirm}
            className={cn(
              "inline-flex h-9 items-center rounded-full px-4 text-label",
              destructive ? "bg-danger text-ivory-50 hover:opacity-90" : "bg-primary text-on-primary hover:bg-primary-pressed",
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function ConfirmDialog({ open, ...rest }: ConfirmDialogProps) {
  return (
    <Portal>
      <AnimatePresence>{open && <DialogBody key="dlg" {...rest} />}</AnimatePresence>
    </Portal>
  );
}
