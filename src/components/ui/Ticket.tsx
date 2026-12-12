import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronRight } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { cn } from "@/lib/cn";
import { formatClock, formatDay, formatINR, pluralise } from "@/lib/format";
import { celebrate } from "@/lib/motion";
import { getOrderEta, getOrderStatus, ORDER_STATUS_META } from "@/store/selectors";
import { useNow } from "@/store/hooks";
import { Countdown } from "./Countdown";
import { OrderProgress, type ProgressSurface } from "./OrderProgress";
import { QrCode } from "./QrCode";
import { orderQrValue } from "@/lib/qr";

export interface TicketProps {
  order: Order;
  /** full: tracking screen · compact: Live Order pill / history row */
  variant?: "full" | "compact";
  /** Compact: navigate on tap (e.g. `/orders/${id}`). */
  to?: string;
  onClick?: () => void;
  className?: string;
}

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

const LOOK: Record<Look, { card: string; token: string; sub: string; surface: ProgressSurface; perf: string }> = {
  outline: {
    card: "bg-surface text-fg outline-2 -outline-offset-2 outline-dashed outline-hairline",
    token: "text-fg",
    sub: "text-fg-2",
    surface: "surface",
    perf: "border-hairline",
  },
  hero: { card: "bg-hero text-on-hero border border-hero-hairline", token: "text-hero-accent", sub: "text-on-hero-2", surface: "hero", perf: "border-on-hero/20" },
  gold: { card: "bg-accent text-on-accent", token: "text-on-accent", sub: "text-on-accent", surface: "accent", perf: "border-on-accent/25" },
  muted: { card: "bg-surface-muted text-fg-2", token: "text-fg-2", sub: "text-fg-2", surface: "surface", perf: "border-hairline" },
};

function stampText(order: Order, status: OrderStatus): string | null {
  if (status === "collected" && order.collectedAt) return `Collected ${formatClock(order.collectedAt)}`;
  if (status === "delivered") return `Delivered ${formatClock(order.collectedAt ?? order.deliveredAt ?? order.placedAt)}`;
  if (status === "expired") return "QR expired";
  if (status === "cancelled") return "Cancelled";
  return null;
}

function Token({ token, className }: { token: string; className?: string }) {
  const reduce = useReducedMotion();
  const letter = token.slice(0, 1);
  const digits = token.slice(1).split("");
  return (
    // No gap between letter and digits: the token reads "A149" everywhere (ticket, pill, alerts, QR screen).
    <span className={cn("inline-flex items-baseline", className)} aria-label={`Token ${token}`}>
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
    </span>
  );
}

/** Stub line: what the countdown is about. */
function etaCopy(status: OrderStatus): string {
  switch (status) {
    case "awaiting_payment":
      return "QR valid for";
    case "scheduled":
      return "Ready at interval";
    case "placed":
    case "preparing":
      return "Ready in";
    case "on_the_way":
      return "At your seat in";
    default:
      return "";
  }
}

/**
 * The order ticket. Notched perforation, token, 4-step progress, stub with
 * counter/seat, live ETA and a mini QR for staff scan.
 * Looks: awaiting_payment (dashed outline) · scheduled/placed/preparing/on_the_way (hero navy) ·
 * ready (gold + pulse) · collected/delivered/expired/cancelled (muted + stamp).
 */
export function Ticket({ order, variant = "full", to, onClick, className }: TicketProps) {
  const now = useNow();
  const status = getOrderStatus(order, now);
  if (variant === "compact") return <CompactTicket order={order} status={status} to={to} onClick={onClick} className={className} />;

  const look = lookFor(status);
  const L = LOOK[look];
  const meta = ORDER_STATUS_META[status];
  const eta = getOrderEta(order, now);
  const stamp = stampText(order, status);
  const where = order.fulfilment === "seat" ? `${order.screen} · Seat ${order.seatLabel}` : `Counter ${order.counter}`;

  return (
    <div className={cn("relative", className)}>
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
          style={{ transformPerspective: 900, ["--notch-y" as string]: "calc(100% - 112px)" }}
          className={cn("relative overflow-hidden rounded-lg ticket-notch-y", L.card)}
        >
          <div className="px-5 pb-5 pt-5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-overline">{meta.label}</span>
              <span className={cn("tnum text-caption", L.sub)}>{order.id}</span>
            </div>
            <div className="flex justify-center py-5">
              <Token token={order.token} className={cn("text-display", L.token)} />
            </div>
            {status !== "expired" && status !== "cancelled" && <OrderProgress order={order} surface={L.surface} />}
          </div>

          <div aria-hidden className={cn("mx-4 border-t-2 border-dashed", L.perf)} />

          <div className="flex h-28 items-center justify-between gap-4 px-5">
            <dl className="min-w-0 space-y-0.5">
              <dt className="sr-only">Where</dt>
              <dd className="text-headline">{where}</dd>
              <dt className="sr-only">Items</dt>
              <dd className={cn("text-caption", L.sub)}>
                {pluralise(order.totals.itemCount, "item")} · <span className="price">{formatINR(order.totals.total)}</span>
              </dd>
              {eta.targetAt != null && (
                <>
                  <dt className="sr-only">Time</dt>
                  <dd className={cn("text-label", L.sub)}>
                    {etaCopy(status)} <Countdown to={eta.targetAt} className="price" />
                  </dd>
                </>
              )}
            </dl>
            <QrCode
              value={orderQrValue(order.id, order.token)}
              size={60}
              inactive={look === "muted"}
              label={`Staff scan code for order ${order.id}`}
            />
          </div>

          {stamp && (
            <span
              aria-hidden
              className={cn(
                "absolute right-5 top-14 rotate-[-10deg] rounded-xs border-2 px-2 py-0.5 text-overline",
                status === "collected" || status === "delivered" ? "border-success text-success" : "border-danger text-danger",
              )}
            >
              {stamp}
            </span>
          )}
        </motion.article>
      </AnimatePresence>
    </div>
  );
}

/** "8:47 PM" today, else "Yesterday" / "12 Dec". */
function pastLabel(order: Order, now: number): string {
  const at = order.collectedAt ?? order.deliveredAt ?? order.cancelledAt ?? order.placedAt;
  const day = formatDay(at, now);
  return day === "Today" ? formatClock(at) : day;
}

function CompactTicket({
  order,
  status,
  to,
  onClick,
  className,
}: {
  order: Order;
  status: OrderStatus;
  to?: string;
  onClick?: () => void;
  className?: string;
}) {
  const now = useNow();
  const look = lookFor(status);
  const L = LOOK[look];
  const meta = ORDER_STATUS_META[status];
  const eta = getOrderEta(order, now);
  const live = look === "hero" || look === "gold" || look === "outline";

  const inner = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-3 pl-4">
        <span aria-hidden className="relative flex size-2.5 shrink-0">
          {live && <span className={cn("absolute inset-0 rounded-full animate-pulse-ring", look === "gold" ? "bg-on-accent" : "bg-hero-accent")} />}
          <span
            className={cn(
              "relative size-2.5 rounded-full",
              look === "gold" ? "bg-on-accent" : look === "hero" ? "bg-hero-accent" : look === "outline" ? "bg-warning" : "bg-fg-3",
            )}
          />
        </span>
        <span className="min-w-0">
          <span className={cn("block text-headline", look === "hero" && "text-on-hero")}>
            <span className="font-display tracking-wide">{order.token}</span>
            <span className={cn("font-normal", L.sub)}> · {meta.short}</span>
          </span>
          {/* The total never truncates (320px): the where/items part gives way first. */}
          <span className={cn("flex min-w-0 text-caption", L.sub)}>
            <span className="truncate">
              {order.fulfilment === "seat" ? `To seat ${order.seatLabel}` : `Counter ${order.counter}`} · {pluralise(order.totals.itemCount, "item")}
            </span>
            <span className="shrink-0 whitespace-pre"> · {formatINR(order.totals.total)}</span>
          </span>
        </span>
      </span>
      <span className="flex w-21 shrink-0 items-center justify-center gap-0.5">
        {eta.targetAt != null ? (
          <Countdown to={eta.targetAt} className="price text-headline" />
        ) : (
          <span className={cn("text-caption", L.sub)}>{pastLabel(order, now)}</span>
        )}
        <ChevronRight size={16} strokeWidth={2} aria-hidden className={L.sub} />
      </span>
    </>
  );

  const cls = cn(
    "relative flex h-16 w-full items-center rounded-md text-left ticket-notch-x transition-transform duration-(--dur-instant) active:scale-[0.98]",
    L.card,
    className,
  );
  const style = { ["--notch-x" as string]: "calc(100% - 84px)" };
  const label = `Order ${order.token}, ${meta.label}. Open ticket`;

  if (to) {
    return (
      <Link to={to} className={cls} style={style} aria-label={label}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cls} style={style} aria-label={label}>
        {inner}
      </button>
    );
  }
  return (
    <div className={cls} style={style}>
      {inner}
    </div>
  );
}
