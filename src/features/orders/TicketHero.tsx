import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Maximize2 } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { cn } from "@/lib/cn";
import { formatClock, formatINR, pluralise } from "@/lib/format";
import { celebrate } from "@/lib/motion";
import { orderQrValue } from "@/lib/qr";
import { ORDER_STATUS_META } from "@/store/selectors";
import { Countdown } from "@/components/ui/Countdown";
import { OrderProgress, type ProgressSurface } from "@/components/ui/OrderProgress";
import { QrCode } from "@/components/ui/QrCode";

type Look = "outline" | "hero" | "gold" | "muted";

function lookFor(status: OrderStatus): Look {
  switch (status) {
    case "awaiting_payment":
      return "outline";
    case "ready":
      return "gold";
    case "collected":
    case "delivered":
    case "expired":
    case "cancelled":
      return "muted";
    default:
      return "hero";
  }
}

const LOOK: Record<Look, { card: string; token: string; sub: string; surface: ProgressSurface; perf: string; qrRing: string }> = {
  outline: {
    card: "bg-surface text-fg outline-2 -outline-offset-2 outline-dashed outline-hairline",
    token: "text-fg",
    sub: "text-fg-2",
    surface: "surface",
    perf: "border-hairline",
    qrRing: "ring-hairline",
  },
  hero: {
    card: "bg-hero text-on-hero border border-hero-hairline shadow-raised",
    token: "text-hero-accent",
    sub: "text-on-hero-2",
    surface: "hero",
    perf: "border-on-hero/20",
    qrRing: "ring-on-hero/15",
  },
  gold: {
    card: "bg-accent text-on-accent shadow-raised",
    token: "text-on-accent",
    sub: "text-on-accent",
    surface: "accent",
    perf: "border-on-accent/25",
    qrRing: "ring-on-accent/20",
  },
  muted: {
    card: "bg-surface-muted text-fg border border-hairline",
    token: "text-fg-2",
    sub: "text-fg-2",
    surface: "surface",
    perf: "border-hairline",
    qrRing: "ring-hairline",
  },
};

/** Stub height in px; the notches sit exactly on the perforation above it. */
const STUB = 112;

/** Token with digits that count in (Fraunces display, 56). */
function Token({ token, className }: { token: string; className?: string }) {
  const reduce = useReducedMotion();
  const letter = token.slice(0, 1);
  const digits = token.slice(1).split("");
  return (
    // No gap: the token reads "A149" everywhere (ticket, pill, alerts, QR screen).
    <p className={cn("inline-flex items-baseline", className)} aria-label={`Token ${token}`}>
      <span aria-hidden>{letter}</span>
      <span aria-hidden className="inline-flex">
        {digits.map((d, i) => (
          <motion.span
            key={`${token}-${i}`}
            initial={reduce ? false : { y: "40%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ ...celebrate, delay: 0.15 + i * 0.08 }}
            className="inline-block"
          >
            {d}
          </motion.span>
        ))}
      </span>
    </p>
  );
}

interface StubEta {
  label: string;
  value: ReactNode;
  caption?: string;
}

function stubEta(order: Order, status: OrderStatus): StubEta {
  const big = "price text-headline min-[360px]:text-title-3";
  switch (status) {
    case "awaiting_payment":
      return order.expiresAt
        ? { label: "Pay within", value: <Countdown to={order.expiresAt} label="to pay" className={big} />, caption: "then it expires" }
        : { label: "Pay", value: <span className={big}>At counter</span> };
    case "scheduled":
      return {
        label: "Ready at",
        value: <span className={big}>{order.readyAt ? formatClock(order.readyAt) : "Interval"}</span>,
        caption: "for the interval",
      };
    case "placed":
    case "preparing":
      return order.readyAt
        ? {
            label: "Ready in",
            value: <Countdown to={order.readyAt} label="until ready" className={big} />,
            caption: `about ${formatClock(order.readyAt)}`,
          }
        : { label: "Ready in", value: <span className={big}>Soon</span> };
    case "ready":
      return { label: "Ready since", value: <span className={big}>{formatClock(order.readyAt ?? order.placedAt)}</span>, caption: "collect it now" };
    case "on_the_way":
      return order.deliveredAt
        ? {
            label: "Arriving in",
            value: <Countdown to={order.deliveredAt} label="until it reaches your seat" className={big} />,
            caption: `about ${formatClock(order.deliveredAt)}`,
          }
        : { label: "Arriving", value: <span className={big}>Soon</span> };
    case "collected":
      return { label: "Collected", value: <span className={big}>{formatClock(order.collectedAt ?? order.placedAt)}</span> };
    case "delivered":
      return {
        label: "Delivered",
        value: <span className={big}>{formatClock(order.collectedAt ?? order.deliveredAt ?? order.placedAt)}</span>,
      };
    case "expired":
      return { label: "Expired", value: <span className={big}>{formatClock(order.expiresAt ?? order.placedAt)}</span> };
    case "cancelled":
      return { label: "Cancelled", value: <span className={big}>{formatClock(order.cancelledAt ?? order.placedAt)}</span> };
  }
}

function stampFor(status: OrderStatus): { text: string; tone: "success" | "danger" | "neutral" } | null {
  if (status === "collected") return { text: "Collected", tone: "success" };
  if (status === "delivered") return { text: "Delivered", tone: "success" };
  if (status === "expired") return { text: "QR expired", tone: "danger" };
  if (status === "cancelled") return { text: "Cancelled", tone: "neutral" };
  return null;
}

export interface TicketHeroProps {
  order: Order;
  status: OrderStatus;
  now: number;
  /** Tap on the mini QR (enlarge for staff, or go to the payment QR). */
  onQrTap?: () => void;
  /** Hide the mini QR while it is shown enlarged (shared-layout morph). */
  qrHidden?: boolean;
}

/**
 * The full ticket for the tracking screen (§4.7). Notched perforation, status
 * overline + order id, the token in Fraunces, 4-step progress, and a stub with
 * the pickup point, a live ETA and a tappable mini QR. Flips when its look
 * changes (navy → gold on Ready → muted with a stamp once collected).
 */
export function TicketHero({ order, status, now, onQrTap, qrHidden }: TicketHeroProps) {
  const reduce = useReducedMotion();
  const look = lookFor(status);
  const L = LOOK[look];
  const meta = ORDER_STATUS_META[status];
  const eta = stubEta(order, status);
  const stamp = stampFor(status);
  const seat = order.fulfilment === "seat";
  const qrActive = look !== "muted";
  // A fresh order "prints": slides down from the top with an overshoot.
  const fresh = now - (order.paidAt ?? order.placedAt) < 12_000;
  const stampAt = order.collectedAt ?? order.deliveredAt ?? order.cancelledAt ?? order.expiresAt ?? 0;
  const freshStamp = now - stampAt < 60_000;

  return (
    <motion.div
      className="relative"
      initial={fresh && !reduce ? { y: -64, opacity: 0 } : false}
      animate={{ y: 0, opacity: 1 }}
      transition={celebrate}
    >
      {look === "gold" && (
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-lg border-2 border-accent animate-halo" />
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.article
          key={look}
          aria-label={`Order ${order.id}, token ${order.token}, ${meta.label}`}
          initial={{ rotateX: 80, opacity: 0 }}
          animate={{ rotateX: 0, opacity: 1 }}
          exit={{ rotateX: -80, opacity: 0, transition: { duration: 0.16 } }}
          transition={celebrate}
          style={{ transformPerspective: 900, ["--notch-y" as string]: `calc(100% - ${STUB}px)` }}
          className={cn("relative overflow-hidden rounded-lg ticket-notch-y", L.card)}
        >
          <div className="px-5 pb-5 pt-5">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-overline">
                {(look === "hero" || look === "gold") && (
                  <span aria-hidden className="relative flex size-2">
                    <span className={cn("absolute inset-0 rounded-full animate-pulse-ring", look === "gold" ? "bg-on-accent" : "bg-hero-accent")} />
                    <span className={cn("relative size-2 rounded-full", look === "gold" ? "bg-on-accent" : "bg-hero-accent")} />
                  </span>
                )}
                {look === "outline" && <span aria-hidden className="size-2 rounded-full bg-warning" />}
                {meta.label}
              </span>
              <span className={cn("tnum text-caption", L.sub)}>{order.id}</span>
            </div>
            <div className="flex justify-center pb-5 pt-4">
              <Token token={order.token} className={cn("text-token", L.token)} />
            </div>
            {status !== "expired" && status !== "cancelled" ? (
              <OrderProgress order={order} surface={L.surface} />
            ) : (
              <p className={cn("text-center text-label", L.sub)}>
                {status === "expired" ? "Not paid in time · nothing charged" : "This order won't be prepared"}
              </p>
            )}
          </div>

          <div aria-hidden className={cn("mx-4 border-t-2 border-dashed", L.perf)} />

          <div className="flex items-center gap-3 px-5" style={{ height: STUB }}>
            <dl className="grid min-w-0 flex-1 grid-cols-1 gap-2 min-[360px]:grid-cols-2 min-[360px]:gap-3">
              <div className="flex min-w-0 items-baseline justify-between gap-2 min-[360px]:block">
                <dt className={cn("text-overline", L.sub)}>{seat ? "To your seat" : "Pickup"}</dt>
                <dd className="truncate text-headline min-[360px]:text-title-3">{seat ? order.seatLabel : `Counter ${order.counter}`}</dd>
                <dd className={cn("hidden truncate text-caption min-[360px]:block", L.sub)}>
                  {pluralise(order.totals.itemCount, "item")} · <span className="price">{formatINR(order.totals.total)}</span>
                </dd>
              </div>
              <div className="flex min-w-0 items-baseline justify-between gap-2 min-[360px]:block">
                <dt className={cn("text-overline", L.sub)}>{eta.label}</dt>
                <dd className="truncate">{eta.value}</dd>
                {eta.caption && <dd className={cn("hidden truncate text-caption min-[360px]:block", L.sub)}>{eta.caption}</dd>}
              </div>
            </dl>
            <div className="relative size-18 shrink-0">
              {!qrHidden &&
                (qrActive && onQrTap ? (
                  <motion.button
                    type="button"
                    layoutId={`order-qr-${order.id}`}
                    onClick={onQrTap}
                    whileTap={{ scale: 0.96 }}
                    aria-label={status === "awaiting_payment" ? "Open payment QR" : "Enlarge QR for staff to scan"}
                    className={cn("relative block rounded-sm ring-1", L.qrRing)}
                  >
                    <QrCode value={orderQrValue(order.id, order.token)} size={56} label={`Staff scan code for order ${order.id}`} />
                    <span
                      aria-hidden
                      className="absolute -bottom-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-navy-950 text-ivory-50 ring-2 ring-ivory-50"
                    >
                      <Maximize2 size={12} strokeWidth={2} />
                    </span>
                  </motion.button>
                ) : (
                  <QrCode
                    value={orderQrValue(order.id, order.token)}
                    size={56}
                    inactive={!qrActive}
                    label={`Staff scan code for order ${order.id}${qrActive ? "" : ", no longer valid"}`}
                  />
                ))}
              {stamp && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <motion.span
                    aria-hidden
                    initial={freshStamp && !reduce ? { scale: 2.4, opacity: 0, rotate: -26 } : false}
                    animate={{ scale: 1, opacity: 1, rotate: -12 }}
                    transition={{ ...celebrate, delay: 0.35 }}
                    className={cn(
                      "whitespace-nowrap rounded-xs border-2 bg-surface px-2 py-1 text-overline shadow-raised",
                      stamp.tone === "success" && "border-success text-success",
                      stamp.tone === "danger" && "border-danger text-danger",
                      stamp.tone === "neutral" && "border-fg-2 text-fg-2",
                    )}
                  >
                    {stamp.text}
                  </motion.span>
                </div>
              )}
            </div>
          </div>

        </motion.article>
      </AnimatePresence>
    </motion.div>
  );
}
