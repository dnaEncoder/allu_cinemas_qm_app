/* /movies/:movieId: poster header, facts, synopsis, today's showtimes, and your ticket when it's your film. */
import { Link, useParams } from "react-router-dom";
import { motion } from "motion/react";
import { Clapperboard, ExternalLink, Popcorn, Star } from "lucide-react";
import type { Movie } from "@/types";
import { getMovie } from "@/data/movies";
import { THEATRE } from "@/data/session";
import { cn } from "@/lib/cn";
import { formatClock, formatRuntime } from "@/lib/format";
import { emphasis } from "@/lib/motion";
import { useNow, useSessionTimeline } from "@/store/hooks";
import type { SessionTimeline } from "@/store/selectors";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { PosterArt } from "@/components/ui/PosterArt";
import { EmptyState } from "@/components/ui/EmptyState";
import { Countdown } from "@/components/ui/Countdown";
import { QrCode } from "@/components/ui/QrCode";
import { Button } from "@/components/ui/Button";
import { buttonClasses } from "@/components/ui/button-styles";
import { ShowProgress } from "@/features/home/ShowProgress";
import { getShowState } from "@/features/home/show-state";
import { seatQrValue } from "@/features/home/session-actions";

/** "7:30 PM" → today's app-time ms. */
function showtimeAt(label: string, now: number): number | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(label.trim());
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  const d = new Date(now);
  d.setHours(h, Number(m[2]), 0, 0);
  return d.getTime();
}

export function MovieScreen() {
  const { movieId } = useParams();
  const movie = movieId ? getMovie(movieId) : undefined;
  const t = useSessionTimeline();

  if (!movie) {
    return (
      <Screen>
        <NavBar title="Movie" back="/home" />
        <EmptyState
          icon={Clapperboard}
          title="Movie not found"
          body="It may have left the theatre."
          action={{ label: "Back to Tonight", to: "/home" }}
        />
      </Screen>
    );
  }

  const mine = t != null && t.session.movieId === movie.id ? t : null;

  return (
    <Screen>
      {/* The hero shows the big title; the bar title fades in once it scrolls away. */}
      <NavBar title={movie.title} back="/home" revealTitleAt={300} />
      <Header movie={movie} />
      <div className="space-y-8 px-5 pt-6">
        {mine ? <TicketPass timeline={mine} /> : null}

        <section aria-labelledby="movie-story">
          <h2 id="movie-story" className="mb-2 text-title-3 text-fg">
            The story
          </h2>
          <p className="text-body text-fg-2">{movie.synopsis}</p>
        </section>

        <Showtimes movie={movie} />

        {mine ? (
          <Link to="/menu" className={buttonClasses({ variant: "primary", fullWidth: true })}>
            <Popcorn size={20} strokeWidth={1.75} aria-hidden />
            Add snacks for this show
          </Link>
        ) : (
          <BookingInfo movie={movie} />
        )}
      </div>
    </Screen>
  );
}

/* ---------- Header ---------- */

function Header({ movie }: { movie: Movie }) {
  return (
    <header className="relative -mt-13 overflow-hidden pt-16">
      {/* soft spotlight behind the poster */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-96 bg-[radial-gradient(70%_55%_at_50%_30%,var(--accent-soft),transparent)]"
      />
      <div className="relative flex flex-col items-center px-5 text-center">
        <motion.div initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={emphasis}>
          <PosterArt movie={movie} className="w-44 rounded-sm shadow-float ring-1 ring-hairline" />
        </motion.div>
        <p className="mt-5 text-title-1 text-fg">{movie.title}</p>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-label text-fg-2">
          <span className="inline-flex items-center gap-1 text-fg">
            <Star size={16} strokeWidth={1.75} className="fill-current text-mark" aria-hidden />
            <span className="tnum">{movie.rating.toFixed(1)}</span>
            <span className="sr-only">out of 10</span>
          </span>
          <span aria-hidden>·</span>
          <span className="rounded-xs border border-hairline px-1.5 text-caption">{movie.certificate}</span>
          <span aria-hidden>·</span>
          <span>{formatRuntime(movie.runtimeMin)}</span>
          <span aria-hidden>·</span>
          <span>{movie.language}</span>
        </p>
        <ul aria-label="Genres" className="mt-3 flex flex-wrap justify-center gap-2">
          {movie.genres.map((g) => (
            <li key={g} className="inline-flex h-7 items-center rounded-full bg-tonal px-3 text-caption font-semibold text-on-tonal">
              {g}
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}

/* ---------- Your ticket ---------- */

function TicketPass({ timeline: t }: { timeline: SessionTimeline }) {
  const now = useNow();
  const state = getShowState(t, now);
  const s = t.session;
  const facts = [
    { label: "Screen", value: s.screen.replace(/^Screen\s*/i, "") },
    { label: "Row", value: s.row },
    { label: "Seat", value: String(s.seat) },
    { label: "Started", value: formatClock(t.showStart) },
  ];
  return (
    <section aria-labelledby="movie-ticket">
      <article
        className="relative overflow-hidden rounded-lg border border-hero-hairline bg-hero text-on-hero shadow-raised ticket-notch-y"
        style={{ ["--notch-y" as string]: "calc(100% - 120px)" }}
      >
        <div className="p-5">
          <div className="flex items-center justify-between">
            <h2 id="movie-ticket" className="text-overline text-on-hero-2">
              Your ticket · Tonight
            </h2>
            <span className="text-caption tracking-wider text-on-hero-2">{s.bookingId}</span>
          </div>
          <dl className="mt-4 grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-overline text-on-hero-2">{f.label}</dt>
                <dd className="mt-0.5 whitespace-nowrap text-headline text-on-hero tnum">{f.value}</dd>
              </div>
            ))}
          </dl>
          <ShowProgress timeline={t} tone="hero" className="mt-5" labels={false} />
          <p className="mt-3 flex items-baseline gap-2 text-label text-on-hero-2">
            {state.lead}
            {state.countdownTo != null && (
              <Countdown to={state.countdownTo} label={state.countdownLabel} className="price text-headline text-hero-accent" />
            )}
          </p>
        </div>
        <div aria-hidden className="mx-4 border-t border-dashed border-on-hero/20" />
        <div className="flex h-[119px] items-center gap-4 px-5">
          <QrCode value={seatQrValue(s)} size={80} label={`Entry QR for booking ${s.bookingId}`} />
          <div className="min-w-0">
            <p className="text-label text-on-hero">Show at the screen entrance</p>
            <p className="mt-0.5 text-caption text-on-hero-2">
              {THEATRE.name}, {THEATRE.location.split(",")[0]} · Pickup at Counter {THEATRE.counter}
            </p>
          </div>
        </div>
      </article>
    </section>
  );
}

/* ---------- Showtimes ---------- */

function Showtimes({ movie }: { movie: Movie }) {
  const now = useNow(30_000);
  return (
    <section aria-labelledby="movie-showtimes">
      <h2 id="movie-showtimes" className="text-title-3 text-fg">
        Showtimes today
      </h2>
      <p className="mb-3 mt-0.5 text-caption text-fg-2">
        {THEATRE.name} · {THEATRE.location}
      </p>
      <ul className="flex flex-wrap gap-2">
        {movie.showtimes.map((label) => {
          const at = showtimeAt(label, now);
          const started = at != null && at <= now;
          return (
            <li
              key={label}
              className={cn(
                "inline-flex h-11 flex-col items-center justify-center rounded-sm border px-4",
                started ? "border-transparent bg-surface-muted" : "border-hairline bg-surface",
              )}
            >
              <span className={cn("text-label tnum", started ? "text-fg-2 line-through decoration-fg-3" : "text-fg")}>{label}</span>
              <span className="sr-only">{started ? ", started" : ", upcoming"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- Not your film ---------- */

function BookingInfo({ movie }: { movie: Movie }) {
  return (
    <section aria-labelledby="movie-booking" className="rounded-md border border-hairline bg-surface p-4">
      <h2 id="movie-booking" className="text-headline text-fg">
        Tickets are booked on Allu Cinemas
      </h2>
      <p className="mt-1 text-body text-fg-2">
        CineFlow handles food for the show you're at. To watch {movie.title}, book on the Allu Cinemas app or at the box office,
        then scan your seat.
      </p>
      <Button
        variant="outline"
        size="md"
        fullWidth
        className="mt-4"
        trailingIcon={ExternalLink}
        disabled
        aria-describedby="movie-booking-note"
      >
        Book on Allu Cinemas
      </Button>
      <p id="movie-booking-note" className="mt-2 text-center text-caption text-fg-2">
        Opens the Allu Cinemas app · not available in this preview
      </p>
    </section>
  );
}
