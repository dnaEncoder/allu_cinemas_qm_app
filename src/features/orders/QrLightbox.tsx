import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Sun, X } from "lucide-react";
import type { Order } from "@/types";
import { orderQrValue } from "@/lib/qr";
import { emphasis, quick } from "@/lib/motion";
import { useFrameElement } from "@/components/shell/frame-context";
import { QrCode } from "@/components/ui/QrCode";

export interface QrLightboxProps {
  order: Order;
  open: boolean;
  onClose: () => void;
}

/**
 * The staff-scan QR, enlarged. Morphs out of the ticket's mini QR (shared
 * layoutId), sits on an ivory card so it scans in both themes, and closes on
 * tap outside, the close button or Escape.
 */
export function QrLightbox({ order, open, onClose }: QrLightboxProps) {
  const frame = useFrameElement();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  const where = order.fulfilment === "seat" ? `${order.screen} · Seat ${order.seatLabel}` : `Counter ${order.counter}`;

  const content = (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-50 flex items-center justify-center px-6">
          <motion.button
            type="button"
            aria-label="Close QR"
            tabIndex={-1}
            onClick={onClose}
            className="absolute inset-0 bg-scrim backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={quick}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96, transition: quick }}
            transition={emphasis}
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-lightbox-title"
            className="relative w-full max-w-80 rounded-lg bg-ivory-50 px-6 pb-6 pt-5 text-center text-navy-950 shadow-float"
          >
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-full text-navy-950 active:bg-navy-950/10"
            >
              <X size={22} strokeWidth={1.75} aria-hidden />
            </button>
            <motion.p
              className="text-overline"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={quick}
            >
              Staff scan · {order.id}
            </motion.p>
            <h2 id="qr-lightbox-title" className="mt-1 text-title-1">
              Token {order.token}
            </h2>
            <motion.div layoutId={`order-qr-${order.id}`} transition={emphasis} className="mx-auto mt-4 w-fit">
              <QrCode
                value={orderQrValue(order.id, order.token)}
                size={208}
                className="p-0"
                label={`Staff scan code for order ${order.id}, token ${order.token}`}
              />
            </motion.div>
            <p className="mt-4 text-headline">Show this at {where}</p>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-caption">
              <Sun size={16} strokeWidth={1.75} aria-hidden />
              Turn brightness up to scan
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return frame ? createPortal(content, frame) : content;
}
