import { memo } from "react";
import { motion } from "motion/react";
import { BellRing, Check, CheckCheck, ChefHat, CircleAlert, HandPlatter, IndianRupee, MessageSquareText, PersonStanding, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { VegMark } from "@/components/ui/VegMark";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/format";
import { useCounter } from "../store";
import { orderClock, formatTimer } from "../selectors";
import type { CounterOrder } from "../types";
import { FulfilmentLine, TimerChip } from "./bits";

interface Props {
  order: CounterOrder;
  now: number;
  fresh?: boolean;
}

/**
 * One order on the board. The whole card opens the detail drawer; the footer holds
 * exactly one primary next step so the counter never has to think about what's next.
 */
export const OrderCard = memo(function OrderCard({ order: o, now, fresh }: Props) {
  const select = useCounter((s) => s.select);
  const clock = orderClock(o, now);
  const packed = o.items.filter((i) => i.packed).length;
  const units = o.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
      className={cn(
        "group relative rounded-md border bg-surface shadow-raised",
        clock.urgency === "late" || o.issue ? "border-danger/60" : "border-hairline",
        fresh && "ring-2 ring-mark/70",
      )}
    >
      <button
        type="button"
        onClick={() => select(o.id)}
        className="block w-full rounded-md p-3.5 pb-3 text-left outline-offset-2"
        aria-label={`Open order ${o.token}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="text-title-2 leading-none text-fg">{o.token}</span>
              {fresh && <span className="rounded-full bg-accent px-2 py-0.5 text-overline text-on-accent">New</span>}
            </div>
            <FulfilmentLine o={o} className="mt-1.5" />
            {o.stage === "unpaid" && (
              <span className="mt-1.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-warning-soft px-2.5 py-0.5 text-caption text-fg">
                <span className="size-1.5 rounded-full bg-warning" aria-hidden />
                Pays at the counter
              </span>
            )}
          </div>
          {o.stage !== "scheduled" && <TimerChip clock={clock} />}
        </div>

        <ul className="mt-3 space-y-1.5 border-t border-hairline pt-2.5">
          {o.items.map((it) => (
            <li key={it.key} className={cn("flex gap-2", it.packed && o.stage === "preparing" && "opacity-55")}>
              <span className="w-6 shrink-0 text-label tnum text-fg">{it.quantity}×</span>
              <span className="min-w-0 flex-1">
                <span className={cn("flex items-center gap-1.5 text-label text-fg", it.packed && o.stage === "preparing" && "line-through")}>
                  {!it.veg && <VegMark veg={false} />}
                  <span className="truncate">{it.name}</span>
                  {it.packed && o.stage === "preparing" && <Check size={16} strokeWidth={1.75} className="text-success" aria-label="packed" />}
                </span>
                {it.summary && <span className="block truncate text-caption text-fg-2">{it.summary}</span>}
              </span>
            </li>
          ))}
        </ul>

        {o.note && (
          <p className="mt-2.5 flex gap-1.5 rounded-xs bg-accent-soft px-2.5 py-1.5 text-caption text-fg">
            <MessageSquareText size={16} strokeWidth={1.75} className="mt-px shrink-0 text-mark" aria-hidden />
            {o.note}
          </p>
        )}
        {o.issue && (
          <p className="mt-2.5 flex gap-1.5 rounded-xs bg-danger-soft px-2.5 py-1.5 text-caption text-danger">
            <CircleAlert size={16} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden />
            {o.issue}
          </p>
        )}

        <StatusLine o={o} now={now} packed={packed} lines={o.items.length} units={units} clockReason={clock.reason} />

        {o.stage === "preparing" && clock.progress != null && (
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-tonal" aria-hidden>
            <div
              className={cn("h-full rounded-full transition-[width] duration-1000 ease-linear", clock.urgency === "ok" ? "bg-primary" : clock.urgency === "soon" ? "bg-warning" : "bg-danger")}
              style={{ width: `${Math.round(clock.progress * 100)}%` }}
            />
          </div>
        )}
      </button>

      <CardActions o={o} />
    </motion.article>
  );
});

function StatusLine({ o, now, packed, lines, units, clockReason }: { o: CounterOrder; now: number; packed: number; lines: number; units: number; clockReason?: string }) {
  const runner = useCounter((s) => s.runners.find((r) => r.id === o.runnerId)?.name);
  let text: React.ReactNode = null;
  if (o.stage === "unpaid") text = <>Collect {formatINR(o.total)} · {units} {units === 1 ? "item" : "items"}</>;
  else if (o.stage === "new") text = <>{units} {units === 1 ? "item" : "items"} · {formatINR(o.total)} paid</>;
  else if (o.stage === "preparing") text = <>Packed {packed} of {lines}{clockReason ? ` · ${clockReason.toLowerCase()}` : ""}</>;
  else if (o.stage === "ready" && o.fulfilment === "pickup")
    text = (
      <span className="flex items-start gap-1.5">
        {o.seenAt ? (
          <CheckCheck size={16} strokeWidth={1.75} className="mt-px shrink-0 text-success" aria-hidden />
        ) : (
          <BellRing size={16} strokeWidth={1.75} className="mt-px shrink-0 text-mark" aria-hidden />
        )}
        <span>
          {o.seenAt ? "Guest opened the alert" : "Guest notified"}
          {o.notifiedAt ? ` ${formatTimer(now - o.notifiedAt)} ago` : ""}
          {o.nudges > 0 && <span className="text-fg-3"> · {o.nudges} {o.nudges === 1 ? "reminder" : "reminders"}</span>}
        </span>
      </span>
    );
  else if (o.stage === "ready") text = "Guest still sees “Preparing”. Notified when it leaves.";
  else if (o.stage === "out")
    text = (
      <span className="inline-flex items-center gap-1.5">
        <PersonStanding size={16} strokeWidth={1.75} className="text-mark" aria-hidden />
        With {runner ?? "runner"}
        {o.seenAt && <span className="text-fg-3">· guest saw it</span>}
      </span>
    );
  if (!text) return null;
  return <p className="mt-2.5 text-caption text-fg-2">{text}</p>;
}

function CardActions({ o }: { o: CounterOrder }) {
  const { accept, markReady, complete, nudge, select, setScanOpen } = useCounter.getState();
  const runners = useCounter((s) => s.runners);
  const free = runners.filter((r) => r.status === "free");
  const assignRunner = useCounter((s) => s.assignRunner);

  const wrap = "flex gap-2 px-3.5 pb-3.5";
  switch (o.stage) {
    case "unpaid":
      return (
        <div className={wrap}>
          <Button size="md" variant="primary" fullWidth leadingIcon={IndianRupee} onClick={() => select(o.id)}>
            Take payment
          </Button>
        </div>
      );
    case "new":
      return (
        <div className={wrap}>
          <Button size="md" variant="primary" fullWidth leadingIcon={ChefHat} onClick={() => accept(o.id)}>
            Accept & start
          </Button>
        </div>
      );
    case "preparing":
      return (
        <div className={wrap}>
          <Button size="md" variant="accent" fullWidth leadingIcon={BellRing} onClick={() => markReady(o.id)}>
            {o.fulfilment === "pickup" ? "Ready · notify guest" : "Ready for runner"}
          </Button>
        </div>
      );
    case "ready":
      if (o.fulfilment === "seat")
        return (
          <div className={cn(wrap, "flex-wrap")}>
            {free.length ? (
              free.map((r) => (
                <Button key={r.id} size="md" variant="primary" className="flex-1" leadingIcon={Send} onClick={() => assignRunner(o.id, r.id)}>
                  Send with {r.name}
                </Button>
              ))
            ) : (
              <Button size="md" variant="outline" fullWidth disabled>
                No runner free
              </Button>
            )}
          </div>
        );
      return (
        <div className={wrap}>
          <Button size="md" variant="tonal" leadingIcon={BellRing} onClick={() => nudge(o.id)} aria-label={`Remind guest for ${o.token}`}>
            Remind
          </Button>
          <Button size="md" variant="primary" className="flex-1" leadingIcon={HandPlatter} onClick={() => setScanOpen(true, o.id)}>
            Hand over
          </Button>
        </div>
      );
    case "out":
      return (
        <div className={wrap}>
          <Button size="md" variant="primary" fullWidth leadingIcon={Check} onClick={() => complete(o.id)}>
            Mark delivered
          </Button>
        </div>
      );
    default:
      return null;
  }
}
