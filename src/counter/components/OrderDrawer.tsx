import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BellRing,
  Check,
  ChefHat,
  CircleAlert,
  CreditCard,
  HandPlatter,
  IndianRupee,
  Phone,
  RotateCcw,
  Send,
  Smartphone,
  Timer,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { ProductImage } from "@/components/ui/ProductImage";
import { VegMark } from "@/components/ui/VegMark";
import { getProduct } from "@/data/products";
import { cn } from "@/lib/cn";
import { formatClock, formatINR } from "@/lib/format";
import { useCounter } from "../store";
import { COUNTER_NO, nudgeNotice, onTheWayNotice, readyNotice } from "../seed";
import { guestSees, orderClock, stageLabel } from "../selectors";
import type { CounterEvent, CounterOrder } from "../types";
import { FulfilmentLine, TimerChip } from "./bits";

const CANCEL_REASONS = ["Item ran out", "Guest asked to cancel", "Guest didn't turn up", "Duplicate order"];

/** Side drawer with everything about one order, and the guest's side of the conversation. */
export function OrderDrawer({ now }: { now: number }) {
  const selectedId = useCounter((s) => s.selectedId);
  const order = useCounter((s) => s.orders.find((o) => o.id === s.selectedId));
  const select = useCounter((s) => s.select);

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && select(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, select]);

  return (
    <AnimatePresence>
      {order && (
        <>
          <motion.div
            key="scrim"
            className="fixed inset-0 z-30 bg-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => select(null)}
          />
          <motion.aside
            key="drawer"
            role="dialog"
            aria-modal="true"
            aria-label={`Order ${order.token}`}
            className="fixed inset-y-0 right-0 z-40 flex w-[34rem] max-w-full flex-col bg-surface-raised shadow-float"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <DrawerBody key={order.id} o={order} now={now} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function DrawerBody({ o, now }: { o: CounterOrder; now: number }) {
  const s = useCounter.getState();
  const runners = useCounter((st) => st.runners);
  const [cancelling, setCancelling] = useState(false);
  const clock = orderClock(o, now);
  const active = !["done", "cancelled"].includes(o.stage);

  return (
    <>
      <header className="flex items-start gap-3 border-b border-hairline px-6 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <p className="text-overline text-fg-2">
            {stageLabel(o)} · {o.id}
          </p>
          <div className="mt-1 flex items-center gap-3">
            <h2 className="text-display text-fg">{o.token}</h2>
            {active && o.stage !== "scheduled" && <TimerChip clock={clock} />}
          </div>
          <FulfilmentLine o={o} className="mt-1.5 text-headline" />
        </div>
        <IconButton icon={X} label="Close" variant="tonal" onClick={() => s.select(null)} />
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {o.issue && (
          <div className="flex items-start gap-3 rounded-md bg-danger-soft px-4 py-3">
            <CircleAlert size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-danger" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-label text-danger">Guest reported a problem</p>
              <p className="text-body text-fg">{o.issue}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => s.resolveIssue(o.id)}>
              Resolved
            </Button>
          </div>
        )}

        {/* Guest + payment */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-md bg-surface-muted p-3.5">
            <p className="flex items-center gap-1.5 text-caption text-fg-2">
              <UserRound size={16} strokeWidth={1.75} aria-hidden /> Guest
            </p>
            <p className="mt-1 text-headline text-fg">{o.guest.name}</p>
            <p className="text-caption text-fg-2">
              {o.guest.tier} member · <span className="tnum">{o.guest.phone}</span>
            </p>
            <button type="button" className="mt-2 inline-flex items-center gap-1.5 text-label text-fg underline-offset-2 hover:underline">
              <Phone size={16} strokeWidth={1.75} aria-hidden /> Call via app
            </button>
          </div>
          <div className="rounded-md bg-surface-muted p-3.5">
            <p className="flex items-center gap-1.5 text-caption text-fg-2">
              <CreditCard size={16} strokeWidth={1.75} aria-hidden /> Payment
            </p>
            <p className="mt-1 price text-headline text-fg">{formatINR(o.total)}</p>
            <p className="text-caption text-fg-2">
              {o.paid ? `Paid · ${o.paymentVia ?? "online"}` : "Not paid · pays at the counter"}
            </p>
            <p className="mt-2 text-caption text-fg-2">Placed {formatClock(o.placedAt)}</p>
          </div>
        </div>

        {o.note && (
          <p className="rounded-md bg-accent-soft px-4 py-3 text-body text-fg">
            <span className="mb-0.5 block text-overline text-fg-2">Note from guest</span>
            {o.note}
          </p>
        )}

        {/* Pack list */}
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-title-3 text-fg">Pack list</h3>
            <span className="text-caption text-fg-2">
              {o.items.filter((i) => i.packed).length} of {o.items.length} packed
            </span>
          </div>
          <ul className="space-y-2">
            {o.items.map((it) => {
              const interactive = o.stage === "preparing" || o.stage === "new";
              return (
                <li key={it.key}>
                  <button
                    type="button"
                    disabled={!interactive}
                    onClick={() => s.togglePacked(o.id, it.key)}
                    aria-pressed={it.packed}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md border p-2.5 text-left transition-colors",
                      it.packed ? "border-success/40 bg-success-soft" : "border-hairline bg-surface",
                    )}
                  >
                    <ProductImage item={{ name: it.name, icon: it.icon, image: getProduct(it.productId)?.image }} size={48} radius="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-headline text-fg">
                        <span className="tnum">{it.quantity}×</span> {it.name} <VegMark veg={it.veg} />
                      </span>
                      {it.summary && <span className="block text-caption text-fg-2">{it.summary}</span>}
                    </span>
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full border-[1.5px]",
                        it.packed ? "border-success bg-success text-white" : "border-hairline text-transparent",
                      )}
                      aria-hidden
                    >
                      <Check size={16} strokeWidth={2.25} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <GuestPreview o={o} now={now} />

        <Timeline events={o.events} />
      </div>

      {/* Footer actions */}
      {active && (
        <footer className="space-y-2 border-t border-hairline px-6 py-4">
          {cancelling ? (
            <div>
              <p className="mb-2 text-label text-fg">
                Why cancel {o.token}? {o.paid ? `${formatINR(o.total)} will be refunded.` : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                {CANCEL_REASONS.map((r) => (
                  <Button key={r} size="sm" variant="destructive" onClick={() => s.cancel(o.id, r)}>
                    {r}
                  </Button>
                ))}
                <Button size="sm" variant="text" chevron={false} onClick={() => setCancelling(false)}>
                  Keep order
                </Button>
              </div>
            </div>
          ) : (
            <>
              <PrimaryActions o={o} now={now} runners={runners} />
              <div className="flex items-center justify-between">
                {(o.stage === "ready" || o.stage === "out") && (
                  <Button size="sm" variant="text" chevron={false} leadingIcon={BellRing} onClick={() => s.nudge(o.id)}>
                    Send reminder
                  </Button>
                )}
                <Button size="sm" variant="text" chevron={false} className="ml-auto text-danger" onClick={() => setCancelling(true)}>
                  Cancel order
                </Button>
              </div>
            </>
          )}
        </footer>
      )}
    </>
  );
}

function PrimaryActions({ o, now, runners }: { o: CounterOrder; now: number; runners: ReturnType<typeof useCounter.getState>["runners"] }) {
  const s = useCounter.getState();
  const expired = o.stage === "unpaid" && (o.qrExpiresAt ?? 0) <= now;
  switch (o.stage) {
    case "unpaid":
      return (
        <div className="space-y-2">
          {expired && (
            <Button size="md" variant="outline" fullWidth leadingIcon={RotateCcw} onClick={() => s.extendQr(o.id)}>
              Guest is here · extend QR 5 min
            </Button>
          )}
          <div className="grid grid-cols-3 gap-2">
            {(["Cash", "UPI at counter", "Card at counter"] as const).map((via, i) => (
              <Button key={via} size="lg" variant={i === 0 ? "accent" : "primary"} leadingIcon={i === 0 ? IndianRupee : i === 1 ? Smartphone : CreditCard} onClick={() => s.takePayment(o.id, via)}>
                {via === "Cash" ? `Cash ${formatINR(o.total)}` : via.replace(" at counter", "")}
              </Button>
            ))}
          </div>
        </div>
      );
    case "scheduled":
      return (
        <Button size="lg" variant="primary" fullWidth leadingIcon={ChefHat} onClick={() => s.startEarly(o.id)}>
          Start now (before release)
        </Button>
      );
    case "new":
      return (
        <Button size="lg" variant="primary" fullWidth leadingIcon={ChefHat} onClick={() => s.accept(o.id)}>
          Accept & start preparing
        </Button>
      );
    case "preparing":
      return (
        <Button size="lg" variant="accent" fullWidth leadingIcon={BellRing} onClick={() => s.markReady(o.id)}>
          {o.fulfilment === "pickup" ? `Mark ready · notify ${o.guest.name.split(" ")[0]}` : "Mark ready for a runner"}
        </Button>
      );
    case "ready":
      if (o.fulfilment === "seat") {
        const free = runners.filter((r) => r.status === "free");
        return free.length ? (
          <div className="flex gap-2">
            {free.map((r) => (
              <Button key={r.id} size="lg" variant="primary" className="flex-1" leadingIcon={Send} onClick={() => s.assignRunner(o.id, r.id)}>
                Send with {r.name}
              </Button>
            ))}
          </div>
        ) : (
          <Button size="lg" variant="outline" fullWidth disabled>
            All runners are out
          </Button>
        );
      }
      return (
        <Button size="lg" variant="primary" fullWidth leadingIcon={HandPlatter} onClick={() => s.setScanOpen(true, o.id)}>
          Hand over · check token
        </Button>
      );
    case "out":
      return (
        <Button size="lg" variant="primary" fullWidth leadingIcon={Check} onClick={() => s.complete(o.id)}>
          Mark delivered
        </Button>
      );
    default:
      return null;
  }
}

/**
 * "What the guest sees": their order status right now, and the push notification
 * they got last (or will get on the next step). Copy matches the customer app.
 */
function GuestPreview({ o, now }: { o: CounterOrder; now: number }) {
  const lastNotify = [...o.events].reverse().find((e) => e.kind === "notify");
  const next =
    o.stage === "preparing" && o.fulfilment === "pickup"
      ? readyNotice(o, now)
      : (o.stage === "ready" && o.fulfilment === "seat") || (o.stage === "preparing" && o.fulfilment === "seat")
        ? onTheWayNotice(o, now)
        : o.stage === "ready"
          ? nudgeNotice(o, now)
          : null;
  const shown = lastNotify ?? next;
  const upcoming = !lastNotify && !!next;

  return (
    <section>
      <h3 className="mb-2 text-title-3 text-fg">What the guest sees</h3>
      <div className="flex gap-4 rounded-lg bg-surface-muted p-4">
        {/* Mini phone */}
        <div className="relative w-52 shrink-0 overflow-hidden rounded-[28px] border-4 border-navy-950 bg-navy-950 px-2.5 pt-2 pb-3 text-ivory-50" aria-hidden>
          <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-ivory-50/20" />
          <p className="text-center text-label tnum text-ivory-50/70">{formatClock(now)}</p>
          <div className="mt-2 rounded-sm bg-ivory-50/12 p-2.5">
            <p className="flex items-center gap-1.5 text-overline text-ivory-50/70">
              <span className="size-3 rounded-[4px] bg-gold-500" /> CineFlow
            </p>
            <p className="mt-1 text-label">{shown ? pushTitle(o, shown) : "No alerts yet"}</p>
            <p className="mt-0.5 line-clamp-3 text-caption text-ivory-50/80">{shown ? pushBody(shown) : "A push lands when you mark the order ready."}</p>
          </div>
          <div className="mt-2 rounded-sm bg-ivory-50 p-2.5 text-navy-950">
            <p className="text-overline opacity-60">Order {o.token}</p>
            <p className="text-label">{guestSees(o)}</p>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3 text-body text-fg">
          <div>
            <p className="text-overline text-fg-2">Order screen says</p>
            <p className="text-headline">{guestSees(o)}</p>
          </div>
          {shown && (
            <div>
              <p className="text-overline text-fg-2">{upcoming ? "Next push, when you act" : "Last push"}</p>
              <p className="text-label">{shown.detail}</p>
              <p className="mt-1 flex items-center gap-1.5 text-caption text-fg-2">
                {upcoming ? (
                  <>
                    <Timer size={16} strokeWidth={1.75} aria-hidden /> Sent on {o.fulfilment === "pickup" ? "Mark ready" : "Send with runner"}
                  </>
                ) : o.seenAt && o.notifiedAt && o.seenAt >= o.notifiedAt ? (
                  <>
                    <Check size={16} strokeWidth={1.75} className="text-success" aria-hidden /> Opened {formatClock(o.seenAt)}
                  </>
                ) : (
                  <>
                    <BellRing size={16} strokeWidth={1.75} className="text-mark" aria-hidden /> Delivered, not opened yet
                  </>
                )}
              </p>
            </div>
          )}
          {o.fulfilment === "pickup" && <p className="text-caption text-fg-2">Guest collects at Counter {COUNTER_NO} by showing the token or QR.</p>}
        </div>
      </div>
    </section>
  );
}

/** Push title, as the customer app words it. */
function pushTitle(o: CounterOrder, e: CounterEvent): string {
  if (e.label.includes("ready")) return `Token ${o.token} is ready`;
  if (e.label.includes("on the way")) return `Token ${o.token} is on the way`;
  if (e.label.includes("cancelled")) return `Order ${o.id} cancelled`;
  if (e.label.includes("Reminder")) return `Your order is waiting`;
  return e.label;
}

/** Push body without the sentence the title already says. */
function pushBody(e: CounterEvent): string {
  return (e.detail ?? "").replace(/^Token \w+ is (ready|on the way)\. /, "");
}

const EVENT_DOT: Record<CounterEvent["kind"], string> = {
  app: "bg-info",
  staff: "bg-primary",
  notify: "bg-mark",
  issue: "bg-danger",
  pay: "bg-success",
};

function Timeline({ events }: { events: CounterEvent[] }) {
  return (
    <section>
      <h3 className="mb-2 text-title-3 text-fg">Timeline</h3>
      <ol className="relative space-y-3 pl-5 before:absolute before:top-1.5 before:bottom-1.5 before:left-[5px] before:w-px before:bg-hairline">
        {[...events].reverse().map((e, i) => (
          <li key={`${e.at}-${i}`} className="relative">
            <span className={cn("absolute top-1.5 -left-5 size-[11px] rounded-full ring-2 ring-surface-raised", EVENT_DOT[e.kind])} aria-hidden />
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-label text-fg">{e.label}</p>
              <p className="shrink-0 text-caption tnum text-fg-3">{formatClock(e.at, { seconds: true })}</p>
            </div>
            {e.detail && <p className={cn("text-caption", e.kind === "notify" ? "text-fg" : "text-fg-2", e.kind === "notify" && "mt-0.5 rounded-xs bg-accent-soft px-2 py-1")}>{e.detail}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
