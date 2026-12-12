/* /welcome: first run. Branded intro → scan the seat QR (simulated) or type a booking ID → confirm → Home. */
import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { BellRing, ChevronLeft, Clock3, MessageSquareText, Armchair, ScanLine, Sparkles, Ticket as TicketIcon } from "lucide-react";
import type { SeatSession } from "@/types";
import { DEFAULT_BOOKING, LINK_SHOW_STARTED_AGO_MIN, THEATRE } from "@/data/session";
import { getMovie } from "@/data/movies";
import { formatClock, formatRuntime } from "@/lib/format";
import { fakeFetch } from "@/lib/fakeFetch";
import { emphasis, standard } from "@/lib/motion";
import { primeAudioOnFirstGesture } from "@/lib/chime";
import { useAppStore, getNow } from "@/store";
import { Screen } from "@/components/ui/Screen";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { TextField } from "@/components/ui/TextField";
import { Switch } from "@/components/ui/Switch";
import { PosterArt } from "@/components/ui/PosterArt";
import { SeatScanner } from "@/features/home/SeatScanner";
import {
  MIN_BOOKING_ID_LENGTH,
  linkResolvedBooking,
  normaliseBookingId,
  resolveBooking,
  type ResolvedBooking,
} from "@/features/home/session-actions";

type Step = "intro" | "scan" | "booking" | "confirm";

const stepVariants = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0, transition: standard },
  exit: { opacity: 0, x: -8, transition: { duration: 0.16 } },
};

export function WelcomeScreen() {
  const navigate = useNavigate();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const [step, setStep] = useState<Step>("intro");
  const [resolved, setResolved] = useState<ResolvedBooking | null>(null);
  const [via, setVia] = useState<"scan" | "booking">("scan");

  const confirm = (r: ResolvedBooking, from: "scan" | "booking") => {
    setResolved(r);
    setVia(from);
    setStep("confirm");
  };

  const start = () => {
    if (resolved) linkResolvedBooking(resolved);
    completeOnboarding();
    navigate("/home", { replace: true });
  };

  return (
    // The welcome flow is always in Auditorium navy and gold: it is the brand's opening titles.
    <div data-theme="auditorium" className="absolute inset-0 bg-bg text-fg">
      <Screen>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} variants={stepVariants} initial="initial" animate="animate" exit="exit" className="flex min-h-full flex-col">
            {step === "intro" && <Intro onScan={() => setStep("scan")} onBooking={() => setStep("booking")} />}
            {step === "scan" && (
              <StepLayout title="Link your seat" onBack={() => setStep("intro")}>
                <SeatScanner
                  target={DEFAULT_BOOKING}
                  onDetected={(b: SeatSession) => confirm({ booking: b, known: true }, "scan")}
                  className="mt-2"
                />
                <div className="mt-6 flex justify-center">
                  <Button variant="text" size="md" leadingIcon={TicketIcon} onClick={() => setStep("booking")}>
                    Enter booking ID instead
                  </Button>
                </div>
              </StepLayout>
            )}
            {step === "booking" && (
              <BookingStep onBack={() => setStep("intro")} onFound={(r) => confirm(r, "booking")} onScan={() => setStep("scan")} />
            )}
            {step === "confirm" && resolved && (
              <ConfirmStep resolved={resolved} onStart={start} onRetry={() => setStep(via)} retryLabel={via === "scan" ? "Not your seat? Scan again" : "Use a different booking ID"} />
            )}
          </motion.div>
        </AnimatePresence>
      </Screen>
    </div>
  );
}

/* ---------- Intro ---------- */

const PERKS = [
  { icon: Clock3, label: "Skip the interval queue" },
  { icon: Armchair, label: "Delivered to your seat" },
  { icon: Sparkles, label: "Earn points every order" },
];

function Intro({ onScan, onBooking }: { onScan: () => void; onBooking: () => void }) {
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden safe-top">
      {/* projector beam */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[70%] bg-[radial-gradient(60%_60%_at_50%_0%,color-mix(in_oklab,var(--color-gold-500)_26%,transparent),transparent_75%)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0.82, 1] }}
        transition={{ duration: 2.4, times: [0, 0.45, 0.7, 1], ease: "easeOut" }}
      />
      <div className="relative flex flex-1 flex-col items-center justify-center px-8 pt-16 text-center">
        <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...emphasis, delay: 0.15 }}>
          <Logo className="h-12" />
        </motion.div>
        <motion.span
          aria-hidden
          className="mt-8 block h-px w-24 origin-center bg-hero-accent"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 0.8 }}
          transition={{ duration: 0.6, delay: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
        />
        <motion.h1
          className="mt-8 text-display text-fg"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...standard, delay: 0.75 }}
        >
          Your interval,
          <br />
          <span className="text-hero-accent">sorted.</span>
        </motion.h1>
        <motion.p
          className="mt-4 max-w-72 text-body text-fg-2"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...standard, delay: 0.9 }}
        >
          Order from your seat at {THEATRE.name} and we'll buzz you the moment it's ready.
        </motion.p>
        <motion.ul
          className="mt-10 flex w-full max-w-80 justify-between gap-3"
          initial="hidden"
          animate="shown"
          variants={{ shown: { transition: { staggerChildren: 0.04, delayChildren: 1.05 } } }}
        >
          {PERKS.map(({ icon: Icon, label }) => (
            <motion.li
              key={label}
              className="flex flex-1 flex-col items-center gap-2"
              variants={{ hidden: { opacity: 0, y: 6 }, shown: { opacity: 1, y: 0, transition: standard } }}
            >
              <span className="flex size-11 items-center justify-center rounded-full bg-tonal text-mark">
                <Icon size={20} strokeWidth={1.75} aria-hidden />
              </span>
              <span className="text-caption text-fg-2">{label}</span>
            </motion.li>
          ))}
        </motion.ul>
      </div>
      <motion.div
        className="relative space-y-2 px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-8"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...emphasis, delay: 1.2 }}
      >
        <Button fullWidth leadingIcon={ScanLine} onClick={onScan}>
          Link your seat
        </Button>
        <div className="flex justify-center">
          <Button variant="text" chevron={false} onClick={onBooking}>
            I have a booking ID
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

/* ---------- Shared step chrome ---------- */

function StepLayout({ title, subtitle, onBack, children }: { title: string; subtitle?: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col safe-top">
      <div className="flex h-13 items-center px-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex size-11 items-center justify-center rounded-full text-fg active:bg-tonal"
        >
          <ChevronLeft size={26} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <div className="flex flex-1 flex-col px-5 pb-[max(env(safe-area-inset-bottom),20px)]">
        <h1 className="text-title-1 text-fg">{title}</h1>
        {subtitle && <p className="mt-2 text-body text-fg-2">{subtitle}</p>}
        <div className="mt-6 flex flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Booking ID ---------- */

function BookingStep({ onBack, onFound, onScan }: { onBack: () => void; onFound: (r: ResolvedBooking) => void; onScan: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const id = normaliseBookingId(value);
  const suggestion = DEFAULT_BOOKING.bookingId;

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (id.length < MIN_BOOKING_ID_LENGTH) {
      setError(`Booking IDs are at least ${MIN_BOOKING_ID_LENGTH} characters, like ${suggestion}`);
      return;
    }
    setError(undefined);
    setBusy(true);
    const r = await fakeFetch(900, resolveBooking(id));
    setBusy(false);
    if (!r) return setError("We couldn't find that booking. Check the ID on your ticket.");
    onFound(r);
  };

  return (
    <StepLayout
      title="Enter your booking ID"
      subtitle="It's on your e-ticket and in the SMS from Allu Cinemas."
      onBack={onBack}
    >
      <form onSubmit={submit} className="flex flex-1 flex-col" noValidate>
        <TextField
          label="Booking ID"
          hideLabel
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          placeholder="e.g. ALU48213"
          value={value}
          error={error}
          hint={error ? undefined : "Any 6+ character reference works in this preview"}
          leading={<TicketIcon size={20} strokeWidth={1.75} aria-hidden />}
          onChange={(e) => {
            setValue(e.target.value.toUpperCase());
            if (error) setError(undefined);
          }}
          className="[&_input]:tracking-wider"
        />
        <AnimatePresence initial={false}>
          {id !== suggestion && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={standard}
              onClick={() => {
                setValue(suggestion);
                setError(undefined);
              }}
              className="mt-4 flex min-h-11 items-center gap-3 self-start rounded-full border border-hairline bg-surface px-4 text-left active:bg-tonal"
            >
              <MessageSquareText size={16} strokeWidth={1.75} className="text-mark" aria-hidden />
              <span className="text-caption text-fg-2">
                From Messages <span className="text-label tracking-wider text-fg">{suggestion}</span>
              </span>
            </motion.button>
          )}
        </AnimatePresence>
        <div className="mt-auto space-y-2 pt-10">
          <Button type="submit" fullWidth loading={busy} disabled={id.length === 0}>
            Find my seat
          </Button>
          <div className="flex justify-center">
            <Button variant="text" chevron={false} leadingIcon={ScanLine} onClick={onScan}>
              Scan the seat QR instead
            </Button>
          </div>
        </div>
      </form>
    </StepLayout>
  );
}

/* ---------- Confirm ---------- */

function ConfirmStep({
  resolved,
  onStart,
  onRetry,
  retryLabel,
}: {
  resolved: ResolvedBooking;
  onStart: () => void;
  onRetry: () => void;
  retryLabel: string;
}) {
  const { booking } = resolved;
  const movie = getMovie(booking.movieId);
  // Same rule as linkSession: a new show is anchored to have started ~40 min ago.
  const [showStart] = useState(() => {
    const s = useAppStore.getState();
    return s.session?.movieId === booking.movieId && s.sessionAnchor != null
      ? s.sessionAnchor
      : getNow() - LINK_SHOW_STARTED_AGO_MIN * 60_000;
  });
  // "Buzz me" is the same pair of device preferences as You → Order-ready alerts.
  const notify = useAppStore((s) => s.preferences.alertSound || s.preferences.alertVibration);
  const setPreference = useAppStore((s) => s.setPreference);

  const toggleNotify = async (next: boolean) => {
    setPreference("alertSound", next);
    setPreference("alertVibration", next);
    if (next) {
      primeAudioOnFirstGesture();
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        try {
          await Notification.requestPermission();
        } catch {
          /* unsupported: in-app alerts still work */
        }
      }
    }
  };

  const facts = [
    { label: "Screen", value: booking.screen.replace(/^Screen\s*/i, "") },
    { label: "Row", value: booking.row },
    { label: "Seat", value: String(booking.seat) },
    { label: "Show", value: formatClock(showStart) },
  ];

  return (
    <StepLayout title="You're in" subtitle="We've matched your seat. Snacks will find you here." onBack={onRetry}>
      <motion.article
        aria-label={`${movie?.title ?? "Your show"}, ${booking.screen}, row ${booking.row}, seat ${booking.seat}`}
        initial={{ opacity: 0, y: -24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={emphasis}
        className="relative overflow-hidden rounded-lg border border-hero-hairline bg-surface ticket-notch-y"
        style={{ ["--notch-y" as string]: "calc(100% - 92px)" }}
      >
        <div className="flex gap-4 p-5 pb-6">
          {movie && <PosterArt movie={movie} showMeta={false} className="w-18 shrink-0 self-start shadow-float" />}
          <div className="min-w-0 pt-0.5">
            <p className="text-overline text-fg-2">Tonight · {THEATRE.location.split(",")[0]}</p>
            <p className="mt-1 text-title-2 text-fg">{movie?.title ?? "Your show"}</p>
            {movie && (
              <p className="mt-1 text-caption text-fg-2">
                {movie.language} · {movie.certificate} · {formatRuntime(movie.runtimeMin)}
              </p>
            )}
          </div>
        </div>
        <div aria-hidden className="mx-4 border-t border-dashed border-hairline" />
        <dl className="grid h-[91px] grid-cols-[1fr_1fr_1fr_auto] items-center gap-2 px-5">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="text-overline text-fg-2">{f.label}</dt>
              <dd className="mt-0.5 whitespace-nowrap text-headline text-highlight tnum">{f.value}</dd>
            </div>
          ))}
        </dl>
      </motion.article>
      <p className="mt-3 text-center text-caption text-fg-2">
        Booking <span className="tracking-wider text-fg">{booking.bookingId}</span>
      </p>

      <div className="mt-6 flex items-center gap-3 rounded-md border border-hairline bg-surface p-4 pr-2">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal text-mark">
          <BellRing size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-label text-fg">Buzz me when it's ready</p>
          <p className="text-caption text-fg-2">A quiet chime and vibration, even mid-scene</p>
        </div>
        <Switch checked={notify} onChange={(v) => void toggleNotify(v)} label="Buzz me when my order is ready" />
      </div>

      <div className="mt-auto space-y-2 pt-8">
        <Button fullWidth onClick={onStart}>
          Start ordering
        </Button>
        <div className="flex justify-center">
          <Button variant="text" chevron={false} onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      </div>
    </StepLayout>
  );
}
