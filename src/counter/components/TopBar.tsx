import { useEffect, useRef } from "react";
import { History, Moon, ScanLine, Search, Sun, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Avatar } from "@/components/ui/Avatar";
import { Switch } from "@/components/ui/Switch";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";
import { useCounter, type FulfilmentFilter } from "../store";
import { COUNTER_NO } from "../seed";
import { formatTimer, showPhase } from "../selectors";
import { Kbd } from "./bits";

export function TopBar({ now }: { now: number }) {
  const { accepting, setAccepting, query, setQuery, setScanOpen, theme, setTheme, setHistoryOpen, doneCount } = useCounter(
    useShallow((s) => ({
      accepting: s.accepting,
      setAccepting: s.setAccepting,
      query: s.query,
      setQuery: s.setQuery,
      setScanOpen: s.setScanOpen,
      theme: s.theme,
      setTheme: s.setTheme,
      setHistoryOpen: s.setHistoryOpen,
      doneCount: s.orders.filter((o) => o.stage === "done" || o.stage === "cancelled").length,
    })),
  );
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" focuses search, "s" opens the scanner (when not typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key.toLowerCase() === "s" && !typing && !e.metaKey && !e.ctrlKey) {
        setScanOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setScanOpen]);

  return (
    <header className="flex h-16 shrink-0 items-center gap-4 border-b border-hairline bg-surface px-5">
      <div className="flex shrink-0 items-center gap-3">
        <Logo className="h-6" />
        <span className="h-6 w-px bg-hairline" aria-hidden />
        <div className="leading-tight">
          <p className="text-headline text-fg">Counter {COUNTER_NO}</p>
          <p className="text-caption text-fg-2">Kokapet · {formatClock(now)}</p>
        </div>
      </div>

      <label className="relative ml-2 flex h-11 max-w-md min-w-48 flex-1 items-center gap-2 rounded-full bg-surface-muted px-4 focus-within:ring-2 focus-within:ring-focus">
        <Search size={20} strokeWidth={1.75} className="shrink-0 text-fg-2" aria-hidden />
        <span className="sr-only">Find an order</span>
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && (setQuery(""), e.currentTarget.blur())}
          placeholder="Token, order no., seat or name"
          className="min-w-0 flex-1 bg-transparent text-body text-fg outline-none placeholder:text-fg-3"
        />
        {query ? (
          <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="text-fg-2">
            <X size={20} strokeWidth={1.75} />
          </button>
        ) : (
          <Kbd>/</Kbd>
        )}
      </label>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <div className={cn("flex h-11 items-center gap-1 rounded-full pr-1 pl-3.5", accepting ? "bg-success-soft" : "bg-tonal")}>
          <span className={cn("size-2 rounded-full", accepting ? "bg-success animate-pulse-ring" : "bg-fg-3")} aria-hidden />
          <span className="text-label text-fg">{accepting ? "Taking orders" : "Paused"}</span>
          <Switch checked={accepting} onChange={setAccepting} label="Take new orders from the app" />
        </div>
        <IconButton icon={History} label={`Order history, ${doneCount} orders`} variant="tonal" badge={false} onClick={() => setHistoryOpen(true)} />
        <IconButton
          icon={theme === "lobby" ? Moon : Sun}
          label={theme === "lobby" ? "Switch to dark display" : "Switch to light display"}
          variant="tonal"
          onClick={() => setTheme(theme === "lobby" ? "auditorium" : "lobby")}
        />
        <Button size="md" variant="primary" leadingIcon={ScanLine} onClick={() => setScanOpen(true)}>
          Scan QR
        </Button>
        <Avatar name="Anil Kumar" size="sm" label="Anil Kumar, shift lead" className="ml-1" />
      </div>
    </header>
  );
}

/** The one navy slab: every screen's interval, so the counter can see the next rush coming. */
export function ShowStrip({ now }: { now: number }) {
  const { shows, orders, screenFilter, setScreenFilter } = useCounter(
    useShallow((s) => ({ shows: s.shows, orders: s.orders, screenFilter: s.screenFilter, setScreenFilter: s.setScreenFilter })),
  );
  const sorted = [...shows].sort((a, b) => a.intervalStart - b.intervalStart);

  return (
    <div className="mx-5 mt-4 grid shrink-0 grid-cols-4 overflow-hidden rounded-lg border border-hero-hairline bg-hero text-on-hero">
      {sorted.map((s, i) => {
        const { phase, ms } = showPhase(s, now);
        const active = orders.filter((o) => o.screen === s.screen && !["done", "cancelled", "scheduled"].includes(o.stage)).length;
        const pre = orders.filter((o) => o.screen === s.screen && o.stage === "scheduled").length;
        const selected = screenFilter === s.screen;
        const progress = phase === "interval" ? 1 - ms / (s.intervalEnd - s.intervalStart) : 0;
        return (
          <button
            key={s.screen}
            type="button"
            aria-pressed={selected}
            onClick={() => setScreenFilter(selected ? null : s.screen)}
            className={cn(
              "relative px-4 py-3 text-left transition-colors duration-(--dur-quick)",
              i > 0 && "border-l border-on-hero/10",
              selected ? "bg-on-hero/10" : "hover:bg-on-hero/5",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-overline text-on-hero-2">{s.screen}</p>
              {phase === "interval" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2 py-0.5 text-overline text-on-accent">
                  <span className="size-1.5 rounded-full bg-on-accent animate-pulse-ring" aria-hidden />
                  Interval now
                </span>
              ) : phase === "soon" ? (
                <span className="rounded-full border border-hero-accent/50 px-2 py-0.5 text-overline text-hero-accent">Next rush</span>
              ) : null}
            </div>
            <p className="mt-1 truncate text-headline">{s.movie}</p>
            <p className="mt-0.5 text-caption text-on-hero-2">
              {phase === "interval" ? (
                <>
                  Ends in <span className="tnum text-on-hero">{formatTimer(ms)}</span> · {active} active
                </>
              ) : phase === "over" ? (
                <>Interval over · {active} active</>
              ) : (
                <>
                  Interval in <span className="tnum text-on-hero">{formatTimer(ms)}</span> · {pre} {pre === 1 ? "pre-order" : "pre-orders"}
                </>
              )}
            </p>
            <div className="mt-2 h-0.75 overflow-hidden rounded-full bg-on-hero/10" aria-hidden>
              <div className="h-full rounded-full bg-hero-accent transition-[width] duration-1000 ease-linear" style={{ width: `${progress * 100}%` }} />
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function FilterBar() {
  const { fulfilmentFilter, setFulfilmentFilter, screenFilter, setScreenFilter, query, orders } = useCounter(
    useShallow((s) => ({
      fulfilmentFilter: s.fulfilmentFilter,
      setFulfilmentFilter: s.setFulfilmentFilter,
      screenFilter: s.screenFilter,
      setScreenFilter: s.setScreenFilter,
      query: s.query,
      orders: s.orders,
    })),
  );
  const active = orders.filter((o) => !["done", "cancelled", "scheduled"].includes(o.stage));
  const done = orders.filter((o) => o.stage === "done" && o.doneAt && o.acceptedAt);
  const avgMs = done.length ? done.reduce((s, o) => s + ((o.doneAt ?? 0) - o.placedAt), 0) / done.length : 0;

  return (
    <div className="flex shrink-0 items-center gap-3 px-5 pt-4 pb-3">
      <SegmentedControl<FulfilmentFilter>
        label="Show orders for"
        value={fulfilmentFilter}
        onChange={setFulfilmentFilter}
        options={[
          { value: "all", label: "All orders" },
          { value: "pickup", label: "Pickup" },
          { value: "seat", label: "Seat delivery" },
        ]}
        className="w-96"
      />
      {(screenFilter || query) && (
        <button
          type="button"
          onClick={() => {
            setScreenFilter(null);
            useCounter.getState().setQuery("");
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-label text-on-primary"
        >
          {[screenFilter, query && `“${query}”`].filter(Boolean).join(" · ")}
          <X size={16} strokeWidth={1.75} aria-hidden />
          <span className="sr-only">Clear filters</span>
        </button>
      )}
      <dl className="ml-auto flex items-center gap-5 text-caption text-fg-2">
        <div className="flex items-baseline gap-1.5">
          <dt>Active</dt>
          <dd className="text-label tnum text-fg">{active.length}</dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt>Served this interval</dt>
          <dd className="text-label tnum text-fg">{done.length}</dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt>Avg order-to-hand</dt>
          <dd className="text-label tnum text-fg">{avgMs ? formatTimer(avgMs) : "—"}</dd>
        </div>
      </dl>
    </div>
  );
}
