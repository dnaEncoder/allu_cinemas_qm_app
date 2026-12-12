/* Seat & show sheet: current seat and live show clock, rescan the seat QR, change seat, fulfilment. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Armchair, ChevronLeft, ScanLine, ShoppingBag, Ticket as TicketIcon } from "lucide-react";
import type { SheetComponentProps } from "./types";
import type { Fulfilment, SeatSession } from "@/types";
import { DEFAULT_BOOKING, SEAT_DELIVERY_FEE, THEATRE } from "@/data/session";
import { cn } from "@/lib/cn";
import { buzz } from "@/lib/chime";
import { fakeFetch } from "@/lib/fakeFetch";
import { formatClock, formatINR } from "@/lib/format";
import { quick, standard } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useNow, useSessionTimeline, useTierInfo } from "@/store/hooks";
import { getCounterLoad, type SessionTimeline } from "@/store/selectors";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Countdown } from "@/components/ui/Countdown";
import { PosterArt } from "@/components/ui/PosterArt";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SeatScanner } from "@/features/home/SeatScanner";
import { ShowProgress } from "@/features/home/ShowProgress";
import { getShowState } from "@/features/home/show-state";
import {
  MIN_BOOKING_ID_LENGTH,
  SEATS_PER_ROW,
  SEAT_ROWS,
  linkResolvedBooking,
  moveSeat,
  normaliseBookingId,
  resolveBooking,
} from "@/features/home/session-actions";

type Mode = "overview" | "scan" | "change" | "booking";

const TITLES: Record<Mode, string> = {
  overview: "Seat & show",
  scan: "Rescan seat QR",
  change: "Change seat",
  booking: "Switch booking",
};

export function SeatSheet({ open, onOpenChange, close }: SheetComponentProps<"seat">) {
  const timeline = useSessionTimeline();
  const hasSession = timeline != null;
  const [mode, setMode] = useState<Mode>(hasSession ? "overview" : "scan");
  const [wasOpen, setWasOpen] = useState(open);
  // Every time the sheet opens, start from the overview (or the scanner when nothing is linked).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMode(hasSession ? "overview" : "scan");
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={TITLES[mode]}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={standard}
        >
          {mode === "overview" && timeline && <Overview timeline={timeline} onMode={setMode} />}
          {mode === "scan" && <ScanMode onBack={hasSession ? () => setMode("overview") : undefined} onLinked={hasSession ? () => setMode("overview") : close} />}
          {mode === "change" && timeline && <ChangeSeat session={timeline.session} onDone={() => setMode("overview")} />}
          {mode === "booking" && <SwitchBooking onDone={() => setMode(hasSession ? "overview" : "scan")} onLinked={() => setMode("overview")} />}
        </motion.div>
      </AnimatePresence>
    </Sheet>
  );
}

/* ---------- Overview ---------- */

function Overview({ timeline: t, onMode }: { timeline: SessionTimeline; onMode: (m: Mode) => void }) {
  const now = useNow();
  const state = getShowState(t, now);
  const s = t.session;
  return (
    <div>
      <div className="flex gap-4">
        {t.movie && <PosterArt movie={t.movie} showMeta={false} className="w-16 shrink-0 self-start" />}
        <div className="min-w-0 pt-0.5">
          <p className="text-headline text-fg">{t.movie?.title ?? "Your show"}</p>
          <p className="mt-0.5 text-body text-fg-2">
            {s.screen} · Row {s.row} · Seat {s.seat}
          </p>
          <p className="mt-1 text-caption text-fg-2">
            Booking <span className="tracking-wider text-fg">{s.bookingId}</span> · Started {formatClock(t.showStart)}
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-md bg-surface-muted p-4">
        <p className="flex items-baseline gap-2 text-headline text-fg">
          {state.lead}
          {state.countdownTo != null && (
            <Countdown to={state.countdownTo} label={state.countdownLabel} className="price text-title-3 text-highlight" />
          )}
        </p>
        <p className="mt-0.5 text-label text-fg-2">{state.detail}</p>
        <ShowProgress timeline={t} tone="surface" className="mt-4" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button variant="tonal" size="md" leadingIcon={ScanLine} onClick={() => onMode("scan")}>
          Rescan QR
        </Button>
        <Button variant="tonal" size="md" leadingIcon={Armchair} onClick={() => onMode("change")}>
          Change seat
        </Button>
      </div>

      <FulfilmentSection seat={`${s.row}${s.seat}`} timeline={t} />

      <div className="mt-4 flex justify-center">
        <Button variant="text" size="md" leadingIcon={TicketIcon} onClick={() => onMode("booking")}>
          Different booking? Enter its ID
        </Button>
      </div>
    </div>
  );
}

function FulfilmentSection({ seat, timeline }: { seat: string; timeline: SessionTimeline }) {
  const now = useNow(30_000);
  const fulfilment = useAppStore((s) => s.fulfilment);
  const setFulfilment = useAppStore((s) => s.setFulfilment);
  const { tier } = useTierInfo();
  const feeWaived = tier.id === "grandeur" || tier.id === "legacy";
  const load = getCounterLoad(timeline, now);
  return (
    <section className="mt-6" aria-labelledby="seat-fulfilment">
      <h3 id="seat-fulfilment" className="mb-3 text-title-3 text-fg">
        How you'll get it
      </h3>
      <SegmentedControl<Fulfilment>
        label="How you'll get your order"
        value={fulfilment}
        onChange={setFulfilment}
        options={[
          { value: "pickup", label: "Counter pickup", icon: ShoppingBag, detail: "Free" },
          { value: "seat", label: "To my seat", icon: Armchair, detail: feeWaived ? `Free for ${tier.name}` : `+${formatINR(SEAT_DELIVERY_FEE)}` },
        ]}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={fulfilment}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={quick}
          className="mt-3 flex items-start gap-2 text-caption text-fg-2"
          aria-live="polite"
        >
          <span
            aria-hidden
            className={cn(
              "mt-1 size-2 shrink-0 rounded-full",
              load.level === "busy" ? "bg-warning" : load.level === "steady" ? "bg-mark" : "bg-success",
            )}
          />
          {fulfilment === "pickup"
            ? `Collect at Counter ${THEATRE.counter}, next to ${timeline.session.screen}. ${load.label}.`
            : `We'll bring it to ${seat} in ${timeline.session.screen} and buzz you as it heads over. Keep your phone dimmed.`}
        </motion.p>
      </AnimatePresence>
    </section>
  );
}

/* ---------- Scan ---------- */

function ScanMode({ onBack, onLinked }: { onBack?: () => void; onLinked: () => void }) {
  const session = useAppStore((s) => s.session);
  const linkSession = useAppStore((s) => s.linkSession);
  const showToast = useAppStore((s) => s.showToast);
  const target: SeatSession = session ?? DEFAULT_BOOKING;

  const detected = (b: SeatSession) => {
    if (!session) linkSession(b.bookingId);
    showToast({ message: session ? `Seat ${b.row}${b.seat} confirmed` : `Linked to ${b.screen} · Seat ${b.row}${b.seat}`, tone: "success" });
    onLinked();
  };

  return (
    <div>
      {onBack && <BackLink onClick={onBack} />}
      <SeatScanner target={target} onDetected={detected} className="mx-auto max-w-72" />
    </div>
  );
}

/* ---------- Change seat ---------- */

function ChangeSeat({ session, onDone }: { session: SeatSession; onDone: () => void }) {
  const [row, setRow] = useState(session.row);
  const [seat, setSeat] = useState(session.seat);
  const showToast = useAppStore((s) => s.showToast);
  const unchanged = row === session.row && seat === session.seat;

  const save = () => {
    moveSeat(row, seat);
    buzz(30);
    showToast({ message: `Seat updated to ${row}${seat}`, tone: "success" });
    onDone();
  };

  return (
    <div>
      <BackLink onClick={onDone} />
      <p className="text-body text-fg-2">
        Moved seats? Pick where you're sitting now in {session.screen}. Your show and orders stay the same.
      </p>

      <div className="mt-5 flex items-center justify-center rounded-md bg-surface-muted py-4" aria-live="polite">
        <div className="text-center">
          <p className="text-overline text-fg-2">Your seat</p>
          <p className="mt-0.5 text-display text-highlight tnum">
            {row}
            {seat}
          </p>
        </div>
      </div>

      <PickerRail label="Row" options={SEAT_ROWS} value={row} onChange={setRow} format={(r) => r} />
      <PickerRail
        label="Seat"
        options={Array.from({ length: SEATS_PER_ROW }, (_, i) => i + 1)}
        value={seat}
        onChange={setSeat}
        format={(n) => String(n)}
      />
      <p className="mt-3 text-caption text-fg-2">Row A is closest to the screen.</p>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="outline" size="md" onClick={onDone}>
          Cancel
        </Button>
        <Button size="md" disabled={unchanged} onClick={save}>
          Save seat
        </Button>
      </div>
    </div>
  );
}

function PickerRail<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format,
}: {
  label: string;
  options: T[];
  value: T;
  onChange: (v: T) => void;
  format: (v: T) => string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const index = options.indexOf(value);
  // Keep the selected option in view (horizontal only, so the sheet never jumps).
  useEffect(() => {
    const el = rail.current;
    const item = el?.children[index] as HTMLElement | undefined;
    if (!el || !item) return;
    const target = item.offsetLeft - el.clientWidth / 2 + item.clientWidth / 2;
    el.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [index]);
  return (
    <fieldset className="mt-5 min-w-0">
      <legend className="mb-2 text-label text-fg">{label}</legend>
      <div ref={rail} role="radiogroup" aria-label={label} className="relative -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 no-scrollbar">
        {options.map((o) => {
          const selected = o === value;
          return (
            <button
              key={String(o)}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${label} ${format(o)}`}
              onClick={() => onChange(o)}
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-sm border text-label tnum transition-colors duration-(--dur-quick) active:scale-[0.96]",
                selected ? "border-transparent bg-primary text-on-primary" : "border-hairline bg-surface text-fg active:bg-tonal",
              )}
            >
              {format(o)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ---------- Switch booking ---------- */

function SwitchBooking({ onDone, onLinked }: { onDone: () => void; onLinked: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const showToast = useAppStore((s) => s.showToast);
  const id = normaliseBookingId(value);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (id.length < MIN_BOOKING_ID_LENGTH) return setError(`Booking IDs are at least ${MIN_BOOKING_ID_LENGTH} characters`);
    setBusy(true);
    const r = await fakeFetch(700, resolveBooking(id));
    setBusy(false);
    const linked = r ? linkResolvedBooking(r) : null;
    if (!linked) return setError("We couldn't find that booking. Check the ID on your ticket.");
    showToast({ message: `Linked to ${linked.screen} · ${linked.row}${linked.seat}`, tone: "success" });
    onLinked();
  };

  return (
    <form onSubmit={submit} noValidate>
      <BackLink onClick={onDone} />
      <p className="text-body text-fg-2">Watching something else tonight? Link that booking and we'll follow its show clock.</p>
      <TextField
        className="mt-5"
        label="Booking ID"
        placeholder="e.g. ALU51907"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        value={value}
        error={error}
        hint={error ? undefined : "Try ALU51907 (Devara) or ALU30566 (Inside Out 2)"}
        leading={<TicketIcon size={20} strokeWidth={1.75} aria-hidden />}
        onChange={(e) => {
          setValue(e.target.value.toUpperCase());
          if (error) setError(undefined);
        }}
      />
      <Button type="submit" className="mt-5" fullWidth loading={busy} disabled={id.length === 0}>
        Link booking
      </Button>
    </form>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-2 -mt-1 mb-3 inline-flex h-11 items-center gap-0.5 rounded-sm pl-1 pr-3 text-label text-fg active:bg-tonal"
    >
      <ChevronLeft size={20} strokeWidth={2} aria-hidden />
      Seat & show
    </button>
  );
}
