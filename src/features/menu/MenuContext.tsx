import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Armchair, Check, ChevronDown, Store, type LucideIcon } from "lucide-react";
import type { Fulfilment } from "@/types";
import { THEATRE, SEAT_DELIVERY_FEE } from "@/data/session";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/format";
import { quick } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useNow, useSessionTimeline, useTierInfo } from "@/store/hooks";
import { getCounterLoad } from "@/store/selectors";

const SEAT_RUN_MIN = 4;

const PILL =
  "relative inline-flex h-9 min-w-0 items-center gap-1.5 rounded-full border border-hairline bg-surface pl-3 pr-2.5 text-label text-fg " +
  "transition-colors duration-(--dur-instant) active:bg-tonal before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']";

/** Seat pill → seat & show sheet. Fulfilment pill → pickup / seat delivery. Kitchen load line. */
export function MenuContext() {
  const session = useAppStore((s) => s.session);
  const openSheet = useAppStore((s) => s.openSheet);
  const seat = session ? `${session.row}${session.seat}` : null;

  return (
    <div className="pt-2">
      <div className="relative flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => openSheet({ type: "seat" })}
          className={PILL}
          aria-label={seat ? `Seat ${seat}, ${session?.screen}. Change seat or show` : "Link your seat"}
        >
          <Armchair size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-mark" />
          <span className="truncate">{seat ? `${session?.screen} · Seat ${seat}` : "Link your seat"}</span>
          <ChevronDown size={16} strokeWidth={2} aria-hidden className="shrink-0 text-fg-2" />
        </button>
        <FulfilmentPill seat={seat} />
      </div>
      <KitchenLine seat={seat} />
    </div>
  );
}

function FulfilmentPill({ seat }: { seat: string | null }) {
  const fulfilment = useAppStore((s) => s.fulfilment);
  const setFulfilment = useAppStore((s) => s.setFulfilment);
  const { tier } = useTierInfo();
  const feeWaived = tier.id === "grandeur" || tier.id === "legacy";
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (f: Fulfilment) => {
    setFulfilment(f);
    setOpen(false);
    trigger.current?.focus();
  };

  const isSeat = fulfilment === "seat" && !!seat;
  return (
    <div ref={root} className="min-w-0">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        aria-label={`${isSeat ? "Seat delivery" : `Pickup at Counter ${THEATRE.counter}`}. Change how you get your order`}
        className={cn(PILL, "max-w-full", open && "bg-tonal")}
      >
        {isSeat ? (
          <Armchair size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-mark" />
        ) : (
          <Store size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-mark" />
        )}
        <span className="truncate">{isSeat ? "Seat delivery" : `Pickup · Counter ${THEATRE.counter}`}</span>
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden
          className={cn("shrink-0 text-fg-2 transition-transform duration-(--dur-quick)", open && "rotate-180")}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            role="dialog"
            aria-label="How do you want your order?"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={quick}
            style={{ transformOrigin: "top left" }}
            className="absolute inset-x-0 top-full z-40 mx-auto mt-2 max-w-80 rounded-md border border-hairline bg-surface-raised p-1.5 shadow-float"
          >
            <p className="px-3 pb-1 pt-2 text-overline text-fg-2">How do you want it?</p>
            <div role="radiogroup" aria-label="Fulfilment">
              <FulfilmentOption
                icon={Store}
                title={`Pickup at Counter ${THEATRE.counter}`}
                detail="Show your token · no fee"
                checked={!isSeat}
                onSelect={() => choose("pickup")}
              />
              <FulfilmentOption
                icon={Armchair}
                title="Seat delivery"
                detail={
                  !seat ? (
                    "Link your seat to turn this on"
                  ) : feeWaived ? (
                    <>To {seat} · free for {tier.name} members</>
                  ) : (
                    <>
                      To {seat} · <span className="price">{formatINR(SEAT_DELIVERY_FEE)}</span> fee
                    </>
                  )
                }
                checked={isSeat}
                disabled={!seat}
                onSelect={() => choose("seat")}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FulfilmentOption({
  icon: Icon,
  title,
  detail,
  checked,
  disabled,
  onSelect,
}: {
  icon: LucideIcon;
  title: string;
  detail: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      onClick={onSelect}
      className="flex min-h-14 w-full items-center gap-3 rounded-sm px-3 py-2 text-left transition-colors duration-(--dur-instant) active:bg-tonal disabled:opacity-50"
    >
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", checked ? "bg-accent-soft text-mark" : "bg-tonal text-fg-2")}>
        <Icon size={18} strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-fg">{title}</span>
        <span className="block text-caption text-fg-2">{detail}</span>
      </span>
      {checked && <Check size={20} strokeWidth={2.25} aria-hidden className="shrink-0 text-mark" />}
    </button>
  );
}

const LEVEL_DOT = { quiet: "bg-success", steady: "bg-warning", busy: "bg-danger" } as const;
const LEVEL_WORD = { quiet: "Quiet now", steady: "Getting busy", busy: "Interval rush" } as const;

function KitchenLine({ seat }: { seat: string | null }) {
  const timeline = useSessionTimeline();
  const now = useNow(30_000);
  const fulfilment = useAppStore((s) => s.fulfilment);
  const load = getCounterLoad(timeline, now);
  const isSeat = fulfilment === "seat" && !!seat;
  const text = isSeat ? `To ${seat} · about ${load.waitMin + SEAT_RUN_MIN} min` : `Counter ${load.counter} · about ${load.waitMin} min`;
  return (
    <p className="mt-2.5 flex items-center gap-2 text-caption text-fg-2" aria-live="polite">
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", LEVEL_DOT[load.level])} />
      <span className="text-fg">{text}</span>
      <span aria-hidden className="text-fg-3">·</span>
      <span>{LEVEL_WORD[load.level]}</span>
    </p>
  );
}
