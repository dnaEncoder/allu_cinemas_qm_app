import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { celebrate, emphasis } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useOrder } from "@/store/hooks";
import { Button } from "@/components/ui/Button";

/**
 * Global Ready overlay (role="alertdialog"). The token card flips in gold with a
 * repeating pulse. "I'm on my way" dismisses; "View ticket" opens /orders/:id.
 */
export function ReadyAlert() {
  const navigate = useNavigate();
  const orderId = useAppStore((s) => s.readyAlertOrderId);
  const dismiss = useAppStore((s) => s.dismissReadyAlert);
  const showToast = useAppStore((s) => s.showToast);
  const order = useOrder(orderId ?? undefined);
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (order) primary.current?.focus();
  }, [order]);

  const seat = order?.fulfilment === "seat";

  return (
    <AnimatePresence>
      {order && (
        <motion.div
          key={order.id}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="ready-title"
          aria-describedby="ready-body"
          onKeyDown={(e) => e.key === "Escape" && dismiss()}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 z-[70] flex items-end bg-scrim p-4 pb-[max(env(safe-area-inset-bottom),16px)]"
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={emphasis}
            className="w-full rounded-xl border border-hairline bg-surface-raised p-5 text-fg shadow-float"
          >
            <div className="relative mx-auto mb-5 mt-2 w-full max-w-64" style={{ perspective: 900 }}>
              <span aria-hidden className="absolute inset-0 rounded-lg border-2 border-accent animate-halo" />
              <span aria-hidden className="absolute inset-0 rounded-lg border-2 border-accent animate-halo [animation-delay:1s]" />
              <motion.div
                initial={{ rotateY: 180, opacity: 0.4 }}
                animate={{ rotateY: 0, opacity: 1 }}
                transition={{ ...celebrate, delay: 0.1 }}
                className="relative rounded-lg bg-accent px-6 py-5 text-center text-on-accent"
              >
                <p className="text-overline">{seat ? "On the way" : "Ready"}</p>
                <p className="text-display">{order.token}</p>
                <p className="text-label">{seat ? `To seat ${order.seatLabel}` : `Counter ${order.counter}`}</p>
              </motion.div>
            </div>
            <h2 id="ready-title" className="text-center text-title-2">
              {seat ? "Your order is on its way" : "Your order is ready"}
            </h2>
            <p id="ready-body" className="mx-auto mt-1 max-w-72 text-center text-body text-fg-2">
              {seat
                ? `We're bringing it to ${order.seatLabel}. Keep your token handy.`
                : `Show token ${order.token} or your QR at Counter ${order.counter}.`}
            </p>
            <div className="mt-5 grid gap-2">
              <Button
                ref={primary}
                variant="accent"
                fullWidth
                onClick={() => {
                  dismiss();
                  if (!seat) showToast({ message: `We'll hold it at Counter ${order.counter}`, tone: "success" });
                }}
              >
                {seat ? "Great, thanks" : "I'm on my way"}
              </Button>
              <Button
                variant="tonal"
                fullWidth
                onClick={() => {
                  dismiss();
                  navigate(`/orders/${order.id}`);
                }}
              >
                View ticket
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
