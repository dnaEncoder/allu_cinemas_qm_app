import { AnimatePresence, motion } from "motion/react";
import {
  Ban,
  CalendarClock,
  ChefHat,
  CircleCheck,
  Footprints,
  Hourglass,
  MapPin,
  Store,
  Timer,
  type LucideIcon,
} from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { cn } from "@/lib/cn";
import { standard } from "@/lib/motion";
import { statusBrief } from "./order-copy";

const ICON: Record<OrderStatus, LucideIcon> = {
  awaiting_payment: Store,
  scheduled: CalendarClock,
  placed: Hourglass,
  preparing: ChefHat,
  ready: MapPin,
  on_the_way: Footprints,
  collected: CircleCheck,
  delivered: CircleCheck,
  expired: Timer,
  cancelled: Ban,
};

/**
 * The one line under the ticket that tells you what to do or expect next:
 * queue position, kitchen start time, "Show this at Counter 3", "On its way to G12".
 */
export function StatusBrief({ order, status, now }: { order: Order; status: OrderStatus; now: number }) {
  const { title, body } = statusBrief(order, status, now);
  const Icon = ICON[status];
  const ready = status === "ready";
  const tone =
    status === "awaiting_payment"
      ? "bg-warning-soft text-fg"
      : status === "expired"
        ? "bg-danger-soft text-danger"
        : status === "collected" || status === "delivered"
          ? "bg-success-soft text-success"
          : status === "cancelled"
            ? "bg-tonal text-fg-2"
            : "bg-accent-soft text-mark";

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={status}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
        transition={standard}
        className={cn(
          "flex gap-3",
          ready ? "flex-col items-center px-4 text-center" : "items-start",
          status === "awaiting_payment" && "rounded-md border border-warning/30 bg-warning-soft p-4",
        )}
      >
        {!ready && (
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", status === "awaiting_payment" ? "bg-surface text-fg" : tone)}>
            <Icon size={20} strokeWidth={1.75} aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={cn(ready ? "text-title-2" : "text-headline", "text-fg")}>{title}</p>
          <p className={cn("mt-0.5 text-fg-2", ready ? "text-body" : "text-caption")}>{body}</p>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
