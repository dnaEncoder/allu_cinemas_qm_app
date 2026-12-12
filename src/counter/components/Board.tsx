import { useMemo, useState } from "react";
import { AnimatePresence } from "motion/react";
import { CalendarClock, ChevronDown, Inbox } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { cn } from "@/lib/cn";
import { useCounter } from "../store";
import { applyFilters, formatTimer, sortForColumn } from "../selectors";
import { RELEASE_LEAD_MS } from "../seed";
import type { CounterOrder } from "../types";
import { OrderCard } from "./OrderCard";

interface Column {
  id: string;
  title: string;
  hint: string;
  orders: CounterOrder[];
  /** Ready column splits into two groups. */
  groups?: { title: string; orders: CounterOrder[] }[];
}

export function Board({ now }: { now: number }) {
  const { orders, fulfilmentFilter, screenFilter, query, fresh } = useCounter(
    useShallow((s) => ({ orders: s.orders, fulfilmentFilter: s.fulfilmentFilter, screenFilter: s.screenFilter, query: s.query, fresh: s.fresh })),
  );

  const visible = useMemo(() => applyFilters(orders, fulfilmentFilter, screenFilter, query), [orders, fulfilmentFilter, screenFilter, query]);
  const by = (pred: (o: CounterOrder) => boolean) => sortForColumn(visible.filter(pred), now);

  const scheduled = visible.filter((o) => o.stage === "scheduled").sort((a, b) => (a.scheduledFor ?? 0) - (b.scheduledFor ?? 0));
  const readyPickup = by((o) => o.stage === "ready" && o.fulfilment === "pickup");
  const readySeat = by((o) => o.stage === "ready" && o.fulfilment === "seat");

  const columns: Column[] = [
    { id: "incoming", title: "Incoming", hint: "Accept, or take payment", orders: by((o) => o.stage === "new" || o.stage === "unpaid") },
    { id: "preparing", title: "Preparing", hint: "Pack, then mark ready", orders: by((o) => o.stage === "preparing") },
    {
      id: "ready",
      title: "Ready",
      hint: "Hand over, or send to seat",
      orders: [...readySeat, ...readyPickup],
      groups: [
        { title: "Seat delivery · needs a runner", orders: readySeat },
        { title: "Pickup · waiting for the guest", orders: readyPickup },
      ],
    },
    { id: "out", title: "On the way", hint: "Runner is walking it in", orders: by((o) => o.stage === "out") },
  ];

  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto px-5 pb-4 no-scrollbar">
      {columns.map((col) => (
        <section key={col.id} aria-labelledby={`col-${col.id}`} className="flex min-h-0 min-w-[15.5rem] flex-1 basis-0 flex-col rounded-lg bg-surface-muted">
          <header className="flex items-baseline justify-between gap-2 px-3.5 pt-3 pb-2.5">
            <h2 id={`col-${col.id}`} className="flex items-baseline gap-2 text-headline text-fg">
              {col.title}
              <span className="text-label tnum text-fg-2">{col.orders.length}</span>
            </h2>
            <span className="hidden truncate text-caption text-fg-3 2xl:inline">{col.hint}</span>
          </header>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-2.5 pb-3 no-scrollbar">
            {col.groups ? (
              col.groups.map((g) => (
                <div key={g.title} className="space-y-2.5">
                  {g.orders.length > 0 && <p className="px-1 pt-1 text-overline text-fg-3">{g.title}</p>}
                  <AnimatePresence initial={false} mode="popLayout">
                    {g.orders.map((o) => (
                      <OrderCard key={o.id} order={o} now={now} fresh={!!fresh[o.id]} />
                    ))}
                  </AnimatePresence>
                </div>
              ))
            ) : (
              <AnimatePresence initial={false} mode="popLayout">
                {col.orders.map((o) => (
                  <OrderCard key={o.id} order={o} now={now} fresh={!!fresh[o.id]} />
                ))}
              </AnimatePresence>
            )}

            {col.orders.length === 0 && (
              <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-hairline px-4 py-8 text-center">
                <Inbox size={20} strokeWidth={1.75} className="text-fg-3" aria-hidden />
                <p className="text-label text-fg-2">{EMPTY[col.id]}</p>
              </div>
            )}

            {col.id === "incoming" && scheduled.length > 0 && <ScheduledGroup orders={scheduled} now={now} />}
          </div>
        </section>
      ))}
    </div>
  );
}

const EMPTY: Record<string, string> = {
  incoming: "No new orders. You're all caught up.",
  preparing: "Nothing on the pass.",
  ready: "Nothing waiting for pickup or a runner.",
  out: "No runners out right now.",
};

/** Interval pre-orders, grouped by the interval they're for. They auto-release 10 min before. */
function ScheduledGroup({ orders, now }: { orders: CounterOrder[]; now: number }) {
  const [open, setOpen] = useState(false);
  const select = useCounter((s) => s.select);
  const startEarly = useCounter((s) => s.startEarly);
  const groups = useMemo(() => {
    const m = new Map<string, CounterOrder[]>();
    for (const o of orders) m.set(o.screen, [...(m.get(o.screen) ?? []), o]);
    return [...m.entries()];
  }, [orders]);

  return (
    <div className="rounded-md border border-hairline bg-surface">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left">
        <CalendarClock size={20} strokeWidth={1.75} className="shrink-0 text-mark" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-label text-fg">
            {orders.length} interval {orders.length === 1 ? "pre-order" : "pre-orders"}
          </span>
          <span className="block text-caption text-fg-2">Drop in here 10 min before each interval</span>
        </span>
        <ChevronDown size={20} strokeWidth={1.75} className={cn("shrink-0 text-fg-2 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="space-y-3 border-t border-hairline px-3.5 py-3">
          {groups.map(([screen, list]) => (
            <div key={screen}>
              <p className="mb-1.5 text-caption text-fg-2">
                {screen} · releases in <span className="tnum text-fg">{formatTimer((list[0].scheduledFor ?? now) - RELEASE_LEAD_MS - now)}</span>
              </p>
              <ul className="space-y-1">
                {list.map((o) => (
                  <li key={o.id} className="flex items-center gap-2">
                    <button type="button" onClick={() => select(o.id)} className="flex min-w-0 flex-1 items-baseline gap-2 rounded-xs px-1 py-1 text-left active:bg-tonal">
                      <span className="text-label text-fg">{o.token}</span>
                      <span className="truncate text-caption text-fg-2">
                        {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                      </span>
                    </button>
                    <button type="button" onClick={() => startEarly(o.id)} className="shrink-0 rounded-full px-2.5 py-1 text-caption text-fg underline-offset-2 hover:underline">
                      Start now
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
