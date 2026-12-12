import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { RefreshCw, ScanLine, Sun, TimerOff } from "lucide-react";
import { COUNTER_QR_VALID_MS } from "@/data/session";
import { formatCountdown, formatINR } from "@/lib/format";
import { orderQrValue } from "@/lib/qr";
import { celebrate, quick, standard } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useNow, useOrder, useOrderStatus } from "@/store/hooks";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { QrCode } from "@/components/ui/QrCode";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWakeLock } from "@/features/checkout/useWakeLock";

const STEPS = [
  { title: "Walk to Counter", body: "It's in the lobby, opposite the Screen 1 entrance." },
  { title: "Show this code", body: "Staff scan it to pull up your order. No need to read anything out." },
  { title: "Pay there", body: "Cash, card or UPI. The kitchen starts the moment you've paid." },
];

export function CounterQrScreen() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const order = useOrder(orderId);
  const status = useOrderStatus(order);
  const now = useNow();
  const confirmCounterPayment = useAppStore((s) => s.confirmCounterPayment);
  const refreshQr = useAppStore((s) => s.refreshQr);
  // Celebrate only if we watched it go from unpaid to paid on this screen.
  const [watchedUnpaid] = useState(() => !!order && !order.paidAt);
  const paid = !!order?.paidAt && !order.cancelledAt;
  const celebrating = paid && watchedUnpaid;
  const awaiting = status === "awaiting_payment";
  const expired = status === "expired";
  const wakeLocked = useWakeLock(awaiting);

  useEffect(() => {
    if (!paid || !order) return;
    const t = window.setTimeout(() => navigate(`/orders/${order.id}`, { replace: true }), watchedUnpaid ? 1600 : 0);
    return () => clearTimeout(t);
  }, [paid, order, watchedUnpaid, navigate]);

  if (!order || status === "cancelled") {
    return (
      <Screen>
        <NavBar title="Pay at counter" close="/home" />
        <EmptyState
          icon={TimerOff}
          title={order ? "This order was cancelled" : "We can't find that order"}
          body={order ? "Nothing was charged. Your items are waiting in your cart." : "It may have been cancelled or created on another device."}
          action={order ? { label: "Go to cart", to: "/cart" } : { label: "Back to home", to: "/home" }}
          className="pt-20"
        />
      </Screen>
    );
  }

  const changeMethod = () => {
    const s = useAppStore.getState();
    if (!s.cancelOrder(order.id)) return;
    s.reorder(order.id);
    s.setFulfilment(order.fulfilment);
    s.setSchedule(order.schedule);
    if (order.voucherId) s.applyVoucher(order.voucherId);
    if (order.promoCode) s.applyPromo(order.promoCode);
    if (order.pointsRedeemed > 0) s.setPointsToRedeem(order.pointsRedeemed);
    // They're switching away from the counter: suggest the usual online method instead.
    s.setPaymentMethod(s.orders.find((o) => !o.cancelledAt && o.paymentMethod !== "counter")?.paymentMethod ?? "upi");
    s.showToast({ message: `Counter order cancelled · your items are back`, tone: "neutral" });
    navigate("/cart", { replace: true });
  };

  const remaining = order.expiresAt ? Math.max(0, order.expiresAt - now) : 0;
  const qrValue = orderQrValue(order.id, order.token);

  const footer = celebrating ? undefined : expired ? (
    <div className="space-y-2">
      <Button variant="primary" fullWidth leadingIcon={RefreshCw} onClick={() => refreshQr(order.id)}>
        Refresh QR
      </Button>
      <Button variant="text" fullWidth chevron={false} onClick={changeMethod} className="mx-0!">
        Change payment method
      </Button>
    </div>
  ) : (
    <Button variant="tonal" fullWidth onClick={changeMethod}>
      Change payment method
    </Button>
  );

  return (
    <Screen footer={footer}>
      <NavBar title="Pay at counter" close="/home" />
      <AnimatePresence mode="wait" initial={false}>
        {celebrating ? (
          <motion.div
            key="paid"
            role="status"
            aria-live="assertive"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={quick}
            className="flex flex-col items-center px-8 pt-24 text-center"
          >
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={celebrate}
              className="flex size-24 items-center justify-center rounded-full bg-success text-surface"
            >
              <svg viewBox="0 0 24 24" className="size-12" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.2 }} />
              </svg>
            </motion.span>
            <h2 className="mt-6 text-title-2 text-fg">Payment received</h2>
            <p className="mt-2 text-body text-fg-2">
              <span className="price text-fg">{formatINR(order.totals.total)}</span> paid at Counter {order.counter}. Your order is going to the kitchen.
            </p>
            <p className="mt-6 text-caption text-fg-2">Opening your ticket…</p>
          </motion.div>
        ) : (
          <motion.div key="qr" exit={{ opacity: 0, scale: 0.98 }} transition={standard} className="space-y-8 px-5 pb-4 pt-1">
            <section aria-label="Counter payment code" className="rounded-lg border border-hairline bg-surface p-5 shadow-raised">
              <div className="flex items-center justify-between">
                <p className="text-overline text-fg-2">Show at Counter {order.counter}</p>
                <span className="rounded-full border border-dashed border-fg-3/60 px-2 text-caption text-fg-2">Prototype QR</span>
              </div>
              <div className="relative mt-4 flex justify-center">
                <QrCode value={qrValue} size={232} inactive={expired} label={`QR code for order ${order.id}`} className="p-3" />
                <AnimatePresence>
                  {expired && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={standard}
                      className="absolute inset-0 flex items-center justify-center"
                    >
                      <span className="flex items-center gap-2 rounded-full bg-surface-raised px-4 py-2 text-label text-fg shadow-float">
                        <TimerOff size={16} strokeWidth={1.75} aria-hidden />
                        Code expired
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <dl className="mt-5 grid grid-cols-2 divide-x divide-hairline border-t border-hairline pt-4">
                <div>
                  <dt className="text-caption text-fg-2">Amount to pay</dt>
                  <dd className="price mt-0.5 text-title-3 text-fg">{formatINR(order.totals.total)}</dd>
                </div>
                <div className="pl-4">
                  <dt className="text-caption text-fg-2">Order · Token</dt>
                  <dd className="mt-1 text-headline text-fg tnum">
                    {order.id}
                    <span className="text-fg-3"> · </span>
                    {order.token}
                  </dd>
                </div>
              </dl>
            </section>

            <div className="flex items-center gap-4" aria-live="polite">
              <ProgressRing value={remaining / COUNTER_QR_VALID_MS} size={64} stroke={4} tone={expired ? "primary" : "accent"} label="Time left on this code">
                {expired ? (
                  <TimerOff size={20} strokeWidth={1.75} aria-hidden className="text-fg-2" />
                ) : (
                  <span role="timer" aria-label={`${Math.floor(remaining / 60_000)} min ${Math.floor((remaining % 60_000) / 1000)} s until this code expires`} className="text-label text-fg tnum">
                    {formatCountdown(Math.min(remaining, COUNTER_QR_VALID_MS))}
                  </span>
                )}
              </ProgressRing>
              <div className="min-w-0">
                {expired ? (
                  <>
                    <p className="text-headline text-fg">This code has expired</p>
                    <p className="text-caption text-fg-2">Refresh it to get a new one. Your order and token stay the same.</p>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-2 text-headline text-fg">
                      <span aria-hidden className="relative flex size-2">
                        <span className="absolute inset-0 rounded-full bg-mark animate-pulse-ring" />
                        <span className="relative size-2 rounded-full bg-mark" />
                      </span>
                      Waiting for payment
                    </p>
                    <p className="text-caption text-fg-2">We hold your order for 5 minutes. Refresh the code if it runs out.</p>
                  </>
                )}
              </div>
            </div>

            {awaiting && (
              <p className="flex items-start gap-2.5 rounded-sm bg-surface-muted px-3.5 py-3 text-caption text-fg-2">
                <Sun size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0 text-mark" />
                {wakeLocked
                  ? "Your screen will stay on while this code is showing. Turn brightness up so the scanner reads it first time."
                  : "Keep your screen bright and unlocked so the scanner reads it first time."}
              </p>
            )}

            <section aria-labelledby="qr-how">
              <h2 id="qr-how" className="mb-3 text-title-3 text-fg">
                How it works
              </h2>
              <ol className="space-y-4">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-tonal text-label text-fg tnum">{i + 1}</span>
                    <div className="pt-0.5">
                      <p className="text-body font-medium text-fg">{i === 0 ? `${s.title} ${order.counter}` : s.title}</p>
                      <p className="text-caption text-fg-2">{s.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {awaiting && (
              <div className="rounded-md border border-dashed border-hairline p-4">
                <p className="text-overline text-fg-2">Prototype</p>
                <p className="mt-1 text-caption text-fg-2">There's no real counter here. Pretend the staff scanned your code and you paid.</p>
                <Button size="sm" variant="outline" leadingIcon={ScanLine} className="mt-3" onClick={() => confirmCounterPayment(order.id)}>
                  Simulate staff scan
                </Button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Screen>
  );
}
