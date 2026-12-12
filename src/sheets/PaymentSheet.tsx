import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, CircleAlert, CreditCard, Lock, QrCode, Smartphone, Wallet, type LucideIcon } from "lucide-react";
import type { CartTotals, PaymentMethod } from "@/types";
import type { SheetComponentProps } from "./types";
import { THEATRE } from "@/data/session";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/format";
import { celebrate, emphasis, quick, standard } from "@/lib/motion";
import { fakeFetch } from "@/lib/fakeFetch";
import { getNow, useAppStore } from "@/store";
import { useCartTotals } from "@/store/hooks";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import {
  RANDOM_FAILURE_RATE,
  SAVED_CARD,
  UPI_APPS,
  WALLET_NAME,
  readUpiApp,
  saveUpiApp,
  upiAppName,
  walletBalance,
  type UpiAppId,
} from "@/features/checkout/payment";

type Phase = "select" | "processing" | "success" | "failed";
const STEPS = ["Contacting bank…", "Confirming…", "Placing order…"];

export function PaymentSheet(props: SheetComponentProps<"payment">) {
  // Fresh flow on every open.
  const [opens, setOpens] = useState(0);
  const [wasOpen, setWasOpen] = useState(false);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setOpens((n) => n + 1);
  }
  return <PaymentBody key={opens} {...props} />;
}

function PaymentBody({ open, onOpenChange, close }: SheetComponentProps<"payment">) {
  const navigate = useNavigate();
  const storedMethod = useAppStore((s) => s.paymentMethod);
  const setStoredMethod = useAppStore((s) => s.setPaymentMethod);
  const lastUsed = useAppStore((s) => s.orders.find((o) => !o.cancelledAt)?.paymentMethod ?? null);
  const orders = useAppStore((s) => s.orders);
  const fulfilment = useAppStore((s) => s.fulfilment);
  const placeOrder = useAppStore((s) => s.placeOrder);
  const payAndPlaceOrder = useAppStore((s) => s.payAndPlaceOrder);
  const liveTotals = useCartTotals();

  const balance = walletBalance(orders);
  const [method, setMethod] = useState<PaymentMethod>(() =>
    storedMethod === "wallet" && balance < liveTotals.total ? "upi" : storedMethod,
  );
  const [upiApp, setUpiApp] = useState<UpiAppId>(readUpiApp);
  const [phase, setPhase] = useState<Phase>("select");
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState<{ id: string; token: string; amount: number } | null>(null);
  const [counterBusy, setCounterBusy] = useState(false);
  // Freeze the amount once paying starts (placing the order empties the cart).
  const [frozen, setFrozen] = useState<CartTotals | null>(null);
  const totals = frozen ?? liveTotals;
  const timers = useRef<number[]>([]);
  // One payment attempt at a time: a double tap on Pay/Retry must not place the order and then
  // report the (now empty) cart as a failure.
  const inFlight = useRef(false);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Nothing left to pay while the sheet is open (the order already went through, e.g. this body
  // remounted mid-success and lost its redirect timer): close, and land on that order's ticket.
  const nothingToPay = open && !frozen && liveTotals.itemCount === 0 && (phase === "select" || phase === "failed");
  useEffect(() => {
    if (!nothingToPay) return;
    const s = useAppStore.getState();
    const latest = s.orders.find((o) => !o.seeded && !o.cancelledAt);
    close();
    if (latest && getNow() - latest.placedAt < 15_000) {
      navigate(latest.paidAt ? `/orders/${latest.id}` : `/orders/${latest.id}/qr`, { replace: true });
    }
  }, [nothingToPay, close, navigate]);

  const choose = (m: PaymentMethod) => {
    setMethod(m);
    setStoredMethod(m);
  };
  const chooseUpi = (id: UpiAppId) => {
    setUpiApp(id);
    choose("upi");
    saveUpiApp(id);
  };

  const payOnline = async (m: Exclude<PaymentMethod, "counter">) => {
    setFrozen(liveTotals);
    setError(null);
    setStep(0);
    setPhase("processing");
    timers.current.push(window.setTimeout(() => setStep(1), 700));
    const randomDecline = Math.random() < RANDOM_FAILURE_RATE;
    const result = randomDecline
      ? await fakeFetch(1400, { ok: false as const, error: "The bank didn't respond in time. No money was taken." })
      : await payAndPlaceOrder(m);
    if (!result.ok) {
      setFrozen(null);
      setError(result.error);
      setPhase("failed");
      return;
    }
    if (m === "upi") saveUpiApp(upiApp);
    setStep(2);
    await fakeFetch(450);
    setPaid({ id: result.order.id, token: result.order.token, amount: result.order.totals.total });
    setPhase("success");
    timers.current.push(
      window.setTimeout(() => {
        close();
        navigate(`/orders/${result.order.id}`, { replace: true });
      }, 1500),
    );
  };

  const payAtCounter = async () => {
    setCounterBusy(true);
    await fakeFetch(450);
    setFrozen(liveTotals);
    const order = placeOrder("counter");
    setCounterBusy(false);
    if (!order) return;
    close();
    navigate(`/orders/${order.id}/qr`, { replace: true });
  };

  const submit = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const attempt = method === "counter" ? payAtCounter() : payOnline(method);
    void attempt.finally(() => {
      inFlight.current = false;
    });
  };

  const methodLabel =
    method === "upi" ? upiAppName(upiApp) : method === "card" ? `card •••• ${SAVED_CARD.last4}` : method === "wallet" ? WALLET_NAME : "counter";
  const busy = phase === "processing" || phase === "success";

  const footer =
    phase === "select" ? (
      method === "counter" ? (
        <Button variant="primary" fullWidth leadingIcon={QrCode} loading={counterBusy} onClick={submit}>
          Get counter QR
        </Button>
      ) : (
        <Button variant="accent" amount={totals.total} onClick={submit} disabled={totals.itemCount === 0}>
          {method === "upi" ? `Pay with ${upiAppName(upiApp)}` : "Pay"}
        </Button>
      )
    ) : phase === "failed" ? (
      <div className="space-y-2">
        <Button variant="accent" amount={totals.total} onClick={submit}>
          Retry
        </Button>
        <Button variant="text" fullWidth chevron={false} onClick={() => setPhase("select")} className="mx-0!">
          Switch method
        </Button>
      </div>
    ) : undefined;

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !busy && onOpenChange(o)}
      dismissible={!busy}
      showClose={!busy}
      title={phase === "select" ? "Pay" : phase === "failed" ? "Payment failed" : "Paying"}
      hideTitle={phase !== "select"}
      description={
        phase === "select"
          ? `${totals.itemCount} ${totals.itemCount === 1 ? "item" : "items"} · ${fulfilment === "seat" ? "Delivered to your seat" : `Pickup at Counter ${THEATRE.counter}`}`
          : undefined
      }
      footer={footer}
    >
      <AnimatePresence mode="wait" initial={false}>
        {phase === "select" && (
          <motion.div key="select" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={quick}>
            <MethodList
              method={method}
              upiApp={upiApp}
              lastUsed={lastUsed}
              total={totals.total}
              walletBalance={balance}
              onMethod={choose}
              onUpiApp={chooseUpi}
            />
            <p className="mt-4 flex items-center justify-center gap-1.5 text-caption text-fg-2">
              <Lock size={16} strokeWidth={1.75} aria-hidden />
              Secure checkout. A retry never charges you twice.
            </p>
          </motion.div>
        )}
        {phase === "processing" && (
          <motion.div key="processing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={quick}>
            <Processing step={step} amount={totals.total} methodLabel={methodLabel} />
          </motion.div>
        )}
        {phase === "success" && paid && (
          <motion.div key="success" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={quick}>
            <Success amount={paid.amount} orderId={paid.id} token={paid.token} />
          </motion.div>
        )}
        {phase === "failed" && (
          <motion.div key="failed" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={standard}>
            <Failure reason={error ?? "The payment couldn't be completed."} methodLabel={methodLabel} />
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

/* ---------- Method list ---------- */

function MethodList({
  method,
  upiApp,
  lastUsed,
  total,
  walletBalance: balance,
  onMethod,
  onUpiApp,
}: {
  method: PaymentMethod;
  upiApp: UpiAppId;
  lastUsed: PaymentMethod | null;
  total: number;
  walletBalance: number;
  onMethod: (m: PaymentMethod) => void;
  onUpiApp: (id: UpiAppId) => void;
}) {
  const walletShort = balance < total;
  return (
    <div role="radiogroup" aria-label="Payment method" className="divide-y divide-hairline overflow-hidden rounded-md border border-hairline bg-surface">
      <MethodRow
        icon={Smartphone}
        title="UPI"
        subtitle={method === "upi" ? "Choose your UPI app" : `${upiAppName(upiApp)} · instant`}
        selected={method === "upi"}
        lastUsed={lastUsed === "upi"}
        onSelect={() => onMethod("upi")}
        className={method === "upi" ? "border-b-0!" : undefined}
      />
      <AnimatePresence initial={false}>
        {method === "upi" && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={emphasis}
            className="overflow-hidden"
          >
            <div role="radiogroup" aria-label="UPI app" className="grid grid-cols-4 gap-2 px-4 pb-4">
              {UPI_APPS.map((app) => {
                const sel = app.id === upiApp;
                return (
                  <button
                    key={app.id}
                    type="button"
                    role="radio"
                    aria-checked={sel}
                    onClick={() => onUpiApp(app.id)}
                    className={cn(
                      "relative flex flex-col items-center gap-1.5 rounded-sm border-[1.5px] px-1 pb-2 pt-2.5 transition-colors duration-(--dur-quick) active:scale-[0.97]",
                      sel ? "border-primary bg-tonal" : "border-hairline",
                    )}
                  >
                    <span className={cn("flex size-10 items-center justify-center rounded-full text-label font-bold", app.badge)}>{app.mono}</span>
                    <span className={cn("text-caption", sel ? "text-fg" : "text-fg-2")}>{app.name}</span>
                    {sel && (
                      <motion.span
                        layoutId="upi-tick"
                        transition={emphasis}
                        className="absolute right-1 top-1 flex size-4.5 items-center justify-center rounded-full bg-primary text-on-primary"
                      >
                        <Check size={12} strokeWidth={3} aria-hidden />
                      </motion.span>
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <MethodRow
        icon={CreditCard}
        title={`${SAVED_CARD.network} •••• ${SAVED_CARD.last4}`}
        subtitle={`${SAVED_CARD.bank} · expires ${SAVED_CARD.expiry}`}
        selected={method === "card"}
        lastUsed={lastUsed === "card"}
        onSelect={() => onMethod("card")}
      />
      <MethodRow
        icon={Wallet}
        title={WALLET_NAME}
        subtitle={walletShort ? `Balance ${formatINR(balance)} · not enough for this order` : `Balance ${formatINR(balance)}`}
        selected={method === "wallet"}
        lastUsed={lastUsed === "wallet"}
        disabled={walletShort}
        onSelect={() => onMethod("wallet")}
      />
      <MethodRow
        icon={QrCode}
        title="Pay at counter"
        subtitle={`Cash, card or UPI at Counter ${THEATRE.counter}`}
        selected={method === "counter"}
        lastUsed={lastUsed === "counter"}
        onSelect={() => onMethod("counter")}
      />
    </div>
  );
}

function MethodRow({
  icon: Icon,
  title,
  subtitle,
  selected,
  lastUsed,
  disabled,
  onSelect,
  className,
}: {
  className?: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  selected: boolean;
  lastUsed: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn("flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-(--dur-instant) active:bg-tonal disabled:opacity-50", className)}
    >
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", selected ? "bg-primary text-on-primary" : "bg-tonal text-fg")}>
        <Icon size={20} strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 text-body font-medium text-fg">
          {title}
          {lastUsed && <span className="rounded-full bg-accent-soft px-2 text-caption text-fg">Last used</span>}
        </span>
        <span className="block text-caption text-fg-2">{subtitle}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          "flex size-5.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-(--dur-quick)",
          selected ? "border-primary" : "border-fg-3/50",
        )}
      >
        {selected && <motion.span layoutId="pay-radio" transition={emphasis} className="size-2.5 rounded-full bg-primary" />}
      </span>
    </button>
  );
}

/* ---------- Processing / success / failure ---------- */

function Processing({ step, amount, methodLabel }: { step: number; amount: number; methodLabel: string }) {
  return (
    <div className="pb-2 pt-2 text-center">
      <p className="text-caption text-fg-2">Paying with {methodLabel}</p>
      <p className="price mt-1 text-title-1 text-fg">{formatINR(amount)}</p>
      <ol className="mx-auto mt-7 max-w-64 space-y-4 text-left" aria-label="Payment progress">
        {STEPS.map((label, i) => {
          const state = i < step ? "done" : i === step ? "current" : "upcoming";
          return (
            <li key={label} className="flex items-center gap-3" aria-current={state === "current" ? "step" : undefined}>
              <span className="relative flex size-6 shrink-0 items-center justify-center">
                {state === "done" && (
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={emphasis}
                    className="flex size-6 items-center justify-center rounded-full bg-success text-surface"
                  >
                    <Check size={14} strokeWidth={3} aria-hidden />
                  </motion.span>
                )}
                {state === "current" && <span className="size-6 animate-spin rounded-full border-2 border-tonal-strong border-t-mark" />}
                {state === "upcoming" && <span className="size-6 rounded-full border-2 border-hairline" />}
              </span>
              <span className={cn("text-body", state === "upcoming" ? "text-fg-3" : "text-fg", state === "current" && "font-medium")}>{label.replace("…", state === "done" ? "" : "…")}</span>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" role="status" aria-live="polite">
        {STEPS[step]}
      </p>
      <p className="mt-7 text-caption text-fg-2">Please keep this screen open.</p>
    </div>
  );
}

function Success({ amount, orderId, token }: { amount: number; orderId: string; token: string }) {
  return (
    <div role="status" aria-live="assertive" className="flex flex-col items-center pb-4 pt-4 text-center">
      <motion.span
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={celebrate}
        className="relative flex size-20 items-center justify-center rounded-full bg-success text-surface"
      >
        <motion.span
          aria-hidden
          initial={{ scale: 1, opacity: 0.5 }}
          animate={{ scale: 1.8, opacity: 0 }}
          transition={{ duration: 0.9, ease: "easeOut", delay: 0.15 }}
          className="absolute inset-0 rounded-full bg-success"
        />
        <svg viewBox="0 0 24 24" className="relative size-10" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.2, ease: "easeOut" }} />
        </svg>
      </motion.span>
      <h3 className="mt-5 text-title-2 text-fg">Payment successful</h3>
      <p className="mt-1 text-body text-fg-2">
        <span className="price text-fg">{formatINR(amount)}</span> paid · Order {orderId}
      </p>
      <p className="mt-4 text-caption text-fg-2">Token {token} · opening your ticket…</p>
    </div>
  );
}

function Failure({ reason, methodLabel }: { reason: string; methodLabel: string }) {
  return (
    <div role="alert" className="flex flex-col items-center pb-2 pt-4 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-danger-soft text-danger">
        <CircleAlert size={32} strokeWidth={1.75} aria-hidden />
      </span>
      <h3 className="mt-4 text-title-2 text-fg">Payment didn't go through</h3>
      <p className="mt-1.5 max-w-72 text-body text-fg-2">{reason}</p>
      <p className="mt-4 rounded-sm bg-tonal px-3.5 py-2.5 text-caption text-fg-2">
        Tried {methodLabel}. Your order is still in your cart.
      </p>
    </div>
  );
}
