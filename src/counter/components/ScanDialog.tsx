import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CreditCard, Delete, HandPlatter, IndianRupee, QrCode, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { VegMark } from "@/components/ui/VegMark";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/format";
import { useCounter } from "../store";
import { stageLabel } from "../selectors";
import type { CounterOrder } from "../types";
import { FulfilmentLine } from "./bits";

/**
 * Hand-over desk. The guest shows a QR (camera) or reads out the token (keypad).
 * A match shows the bag to hand over, or the amount to collect for pay-at-counter orders.
 */
export function ScanDialog() {
  const open = useCounter((s) => s.scanOpen);
  const target = useCounter((s) => s.scanTarget);
  const close = () => useCounter.getState().setScanOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && useCounter.getState().setScanOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-scrim p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Hand over an order"
            onClick={(e) => e.stopPropagation()}
            initial={{ scale: 0.96, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
            className="grid w-[56rem] max-w-full grid-cols-[1fr_1.1fr] overflow-hidden rounded-lg bg-surface-raised shadow-float"
          >
            <ScanBody key={target ?? "free"} target={target} onClose={close} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ScanBody({ target, onClose }: { target: string | null; onClose: () => void }) {
  const orders = useCounter((s) => s.orders);
  const targetOrder = orders.find((o) => o.id === target);
  const [digits, setDigits] = useState("");
  const [scanned, setScanned] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  const typed = digits.length === 3 ? orders.find((o) => o.token === `A${digits}` && o.stage !== "cancelled") : undefined;
  const match: CounterOrder | undefined = (scanned ? orders.find((o) => o.id === scanned) : undefined) ?? typed;
  const mismatch = !!(targetOrder && match && match.id !== targetOrder.id);
  const notFound = digits.length === 3 && !typed && !scanned;

  // Demo affordance: "scan" the next guest who'd realistically be at the counter.
  const demoCandidate = useMemo(
    () =>
      targetOrder ??
      orders.find((o) => o.stage === "ready" && o.fulfilment === "pickup") ??
      orders.find((o) => o.stage === "unpaid"),
    [orders, targetOrder],
  );

  const press = (k: string) => {
    setScanned(null);
    setDigits((d) => (k === "del" ? d.slice(0, -1) : k === "clr" ? "" : d.length >= 3 ? d : d + k));
  };

  return (
    <>
      {/* Left: camera + keypad */}
      <div className="flex flex-col gap-4 bg-hero p-6 text-on-hero">
        <div className="flex items-center justify-between">
          <p className="text-headline">{targetOrder ? `Check ${targetOrder.token}` : "Scan or type a token"}</p>
          <span className="text-caption text-on-hero-2">
            Press <span className="text-on-hero">Esc</span> to close
          </span>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-navy-950">
          <div className="absolute inset-8 rounded-sm border-2 border-hero-accent/70" />
          <motion.div
            className="absolute inset-x-8 h-0.5 bg-hero-accent shadow-[0_0_16px_2px] shadow-hero-accent/60"
            animate={{ top: ["15%", "82%", "15%"] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          />
          <div className="absolute inset-0 grid place-items-center">
            <QrCode size={24} strokeWidth={1.75} className="text-on-hero-2" aria-hidden />
          </div>
          <p className="absolute inset-x-0 bottom-2 text-center text-caption text-on-hero-2">Hold the guest's QR inside the frame</p>
        </div>
        {demoCandidate && (
          <button
            type="button"
            onClick={() => {
              setDigits(demoCandidate.token.slice(1));
              setScanned(demoCandidate.id);
            }}
            className="self-start rounded-full border border-on-hero/20 px-3 py-1.5 text-caption text-on-hero-2 hover:bg-on-hero/5"
          >
            Demo: scan {demoCandidate.token}'s QR
          </button>
        )}

        <label className="flex items-center gap-2 rounded-md bg-on-hero/10 px-4 py-3">
          <span className="text-title-1 text-hero-accent">A</span>
          <span className="sr-only">Token number</span>
          <input
            ref={inputRef}
            inputMode="numeric"
            value={digits}
            onChange={(e) => {
              setScanned(null);
              setDigits(e.target.value.replace(/\D/g, "").slice(0, 3));
            }}
            placeholder="___"
            className="w-full bg-transparent text-title-1 tracking-[0.3em] tnum text-on-hero outline-none placeholder:text-on-hero/30"
          />
        </label>
        <div className="grid grid-cols-3 gap-2">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "clr", "0", "del"].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              className="grid h-12 place-items-center rounded-sm bg-on-hero/8 text-title-3 text-on-hero active:bg-on-hero/15"
              aria-label={k === "del" ? "Delete" : k === "clr" ? "Clear" : k}
            >
              {k === "del" ? <Delete size={20} strokeWidth={1.75} /> : k === "clr" ? <span className="text-label">Clear</span> : k}
            </button>
          ))}
        </div>
      </div>

      {/* Right: result */}
      <div className="flex min-h-[34rem] flex-col p-6">
        <div className="flex justify-end">
          <IconButton icon={X} label="Close" variant="tonal" onClick={onClose} />
        </div>
        {match ? (
          <MatchPanel o={match} mismatch={mismatch} expected={targetOrder} onDone={onClose} />
        ) : notFound ? (
          <div className="m-auto max-w-xs text-center">
            <CircleAlert size={24} strokeWidth={1.75} className="mx-auto text-danger" aria-hidden />
            <p className="mt-2 text-title-2 text-fg">No order A{digits}</p>
            <p className="mt-1 text-body text-fg-2">Check the number with the guest, or ask them to open the order in the app and show the QR.</p>
          </div>
        ) : (
          <div className="m-auto max-w-xs text-center">
            <p className="text-title-2 text-fg">{targetOrder ? `Ask for ${targetOrder.guest.name.split(" ")[0]}'s token` : "Waiting for a token"}</p>
            <p className="mt-1 text-body text-fg-2">
              {targetOrder
                ? "Scan their QR or type the number they read out. We'll confirm it matches before you hand it over."
                : "Scan the QR on the guest's phone, or type the 3 digits after the A."}
            </p>
          </div>
        )}
      </div>
    </>
  );
}

function MatchPanel({ o, mismatch, expected, onDone }: { o: CounterOrder; mismatch: boolean; expected?: CounterOrder; onDone: () => void }) {
  const s = useCounter.getState();
  const canHandOver = o.stage === "ready" && o.fulfilment === "pickup";

  return (
    <div className="flex flex-1 flex-col">
      {mismatch && expected && (
        <p className="mb-3 flex items-start gap-2 rounded-md bg-danger-soft px-3.5 py-2.5 text-label text-danger">
          <CircleAlert size={20} strokeWidth={1.75} className="shrink-0" aria-hidden />
          This is {o.token}, not {expected.token}. Don't hand over {expected.token}'s bag.
        </p>
      )}
      <p className="text-overline text-fg-2">{stageLabel(o)}</p>
      <div className="mt-1 flex items-baseline gap-3">
        <h3 className="text-display text-fg">{o.token}</h3>
        <span className="text-headline text-fg">{o.guest.name}</span>
      </div>
      <FulfilmentLine o={o} className="mt-1" />

      <ul className="mt-4 space-y-2 rounded-md bg-surface-muted p-3.5">
        {o.items.map((it) => (
          <li key={it.key} className="flex items-baseline gap-2">
            <span className="w-7 text-headline tnum text-fg">{it.quantity}×</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-headline text-fg">
                {it.name} {!it.veg && <VegMark veg={false} />}
              </span>
              {it.summary && <span className="block text-caption text-fg-2">{it.summary}</span>}
            </span>
          </li>
        ))}
      </ul>
      {o.note && <p className="mt-2 rounded-xs bg-accent-soft px-3 py-2 text-caption text-fg">Note: {o.note}</p>}

      <div className="mt-auto pt-5">
        {o.stage === "unpaid" ? (
          <>
            <p className="mb-2 flex items-baseline justify-between text-body text-fg-2">
              Collect from guest <span className="price text-title-3 text-fg">{formatINR(o.total)}</span>
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Button size="lg" variant="accent" leadingIcon={IndianRupee} onClick={() => (s.takePayment(o.id, "Cash"), onDone())}>
                Cash
              </Button>
              <Button size="lg" variant="primary" leadingIcon={Smartphone} onClick={() => (s.takePayment(o.id, "UPI at counter"), onDone())}>
                UPI
              </Button>
              <Button size="lg" variant="primary" leadingIcon={CreditCard} onClick={() => (s.takePayment(o.id, "Card at counter"), onDone())}>
                Card
              </Button>
            </div>
          </>
        ) : canHandOver ? (
          <Button
            size="lg"
            variant="accent"
            fullWidth
            leadingIcon={HandPlatter}
            onClick={() => {
              s.complete(o.id);
              onDone();
            }}
          >
            Hand over {o.token}
          </Button>
        ) : (
          <div className={cn("rounded-md px-4 py-3 text-body", "bg-tonal text-fg")}>
            {o.stage === "preparing" || o.stage === "new"
              ? "Not ready yet. Tell the guest it's being made. They'll get a push the moment it is."
              : o.stage === "ready" || o.stage === "out"
                ? `This is a seat delivery for Seat ${o.seat}. ${o.stage === "out" ? "A runner already has it." : "Send it with a runner, or hand it over here if the guest came to collect."}`
                : o.stage === "done"
                  ? "Already handed over."
                  : stageLabel(o)}
            {o.stage === "ready" && o.fulfilment === "seat" && (
              <Button size="md" variant="primary" className="mt-3" leadingIcon={HandPlatter} onClick={() => (s.complete(o.id), onDone())}>
                Guest is here · hand over
              </Button>
            )}
          </div>
        )}
        <button type="button" onClick={() => (s.select(o.id), onDone())} className="mt-3 text-label text-fg underline-offset-2 hover:underline">
          Open full order
        </button>
      </div>
    </div>
  );
}
