/* Small shared pieces for the counter dashboard. */
import { Armchair, Store, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { CounterOrder } from "../types";
import { formatTimer, type Clock, type Urgency } from "../selectors";

const URGENCY_DOT: Record<Urgency, string> = {
  ok: "bg-success",
  soon: "bg-warning",
  late: "bg-danger",
};

/** Timer chip. Warning is a dot only (never text on light); late turns the text danger. */
export function TimerChip({ clock, className }: { clock: Clock; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-label tnum",
        clock.urgency === "late" ? "bg-danger-soft text-danger" : clock.urgency === "soon" ? "bg-warning-soft text-fg" : "bg-tonal text-fg-2",
        className,
      )}
      title={clock.label}
    >
      <span className={cn("size-1.5 rounded-full", URGENCY_DOT[clock.urgency], clock.urgency === "late" && "animate-pulse-ring")} />
      <span className="sr-only">{clock.label} </span>
      {formatTimer(clock.ms)}
    </span>
  );
}

export function FulfilmentLine({ o, className }: { o: CounterOrder; className?: string }) {
  const Icon: LucideIcon = o.fulfilment === "seat" ? Armchair : Store;
  return (
    <p className={cn("flex items-center gap-1.5 text-label text-fg", className)}>
      <Icon size={16} strokeWidth={1.75} className="shrink-0 text-mark" aria-hidden />
      {o.fulfilment === "seat" ? (
        <span>
          Seat {o.seat} <span className="text-fg-3">·</span> {o.screen}
        </span>
      ) : (
        <span>
          Pickup <span className="text-fg-3">·</span> {o.screen}
        </span>
      )}
    </p>
  );
}

export function SectionTitle({ children, count, action }: { children: React.ReactNode; count?: number; action?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-overline text-fg-2">
        {children}
        {count != null && <span className="rounded-full bg-tonal px-1.5 text-caption tnum text-fg">{count}</span>}
      </h2>
      {action}
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded-[6px] border border-hairline bg-surface px-1.5 text-caption text-fg-3">{children}</kbd>;
}
