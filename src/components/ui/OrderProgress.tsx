import { Check } from "lucide-react";
import type { Order } from "@/types";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";
import { getOrderSteps, getOrderStatus, ORDER_STATUS_META } from "@/store/selectors";
import { useNow } from "@/store/hooks";

export type ProgressSurface = "surface" | "hero" | "accent";

export interface OrderProgressProps {
  order: Order;
  /** Which surface it sits on (sets colours). */
  surface?: ProgressSurface;
  /** Hide labels (compact use). */
  hideLabels?: boolean;
  className?: string;
}

const COLORS: Record<ProgressSurface, { done: string; ring: string; line: string; lineDone: string; label: string; current: string; bg: string }> = {
  surface: { done: "bg-primary text-on-primary", ring: "border-hairline", line: "bg-hairline", lineDone: "bg-primary", label: "text-fg-2", current: "border-mark", bg: "bg-surface" },
  hero: { done: "bg-hero-accent text-navy-950", ring: "border-on-hero/25", line: "bg-on-hero/20", lineDone: "bg-hero-accent", label: "text-on-hero-2", current: "border-hero-accent", bg: "bg-hero" },
  accent: { done: "bg-on-accent text-accent", ring: "border-on-accent/30", line: "bg-on-accent/20", lineDone: "bg-on-accent", label: "text-on-accent", current: "border-on-accent", bg: "bg-accent" },
};

/** 4-step horizontal progress: Placed · Preparing · Ready/On the way · Collected/Delivered. */
export function OrderProgress({ order, surface = "surface", hideLabels, className }: OrderProgressProps) {
  const now = useNow();
  const steps = getOrderSteps(order, now);
  const status = getOrderStatus(order, now);
  const c = COLORS[surface];
  return (
    <div className={className}>
      <span className="sr-only" aria-live="polite">
        {ORDER_STATUS_META[status].label}
      </span>
      <ol aria-label="Order progress" className="grid grid-cols-4">
        {steps.map((step, i) => {
          const next = steps[i + 1];
          return (
            <li
              key={step.key}
              aria-current={step.state === "current" ? "step" : undefined}
              className="relative flex flex-col items-center text-center"
            >
              {i > 0 && (
                <span aria-hidden className={cn("absolute left-0 right-1/2 top-2.25 h-0.5", step.state === "upcoming" ? c.line : c.lineDone)} />
              )}
              {next && (
                <span aria-hidden className={cn("absolute left-1/2 right-0 top-2.25 h-0.5", next.state === "upcoming" ? c.line : c.lineDone)} />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative z-10 flex size-5 items-center justify-center rounded-full",
                  step.state === "done" && c.done,
                  step.state === "current" && cn("border-2 animate-breathe", c.current, c.bg),
                  step.state === "upcoming" && cn("border-2", c.ring, c.bg),
                )}
              >
                {step.state === "done" && <Check size={12} strokeWidth={3} />}
                {step.state === "current" && <span className={cn("size-2 rounded-full", c.lineDone)} />}
              </span>
              {!hideLabels && (
                <span className={cn("mt-1.5 text-caption", c.label, step.state === "current" && "font-semibold")}>
                  {step.label}
                  <span className="sr-only">
                    {step.state === "done" ? ", done" : step.state === "current" ? ", current step" : ", upcoming"}
                  </span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Vertical timeline with times ("~8:44 PM" for estimates). For the tracking screen's Details. */
export function OrderTimeline({ order, className }: { order: Order; className?: string }) {
  const now = useNow();
  const steps = getOrderSteps(order, now);
  const status = getOrderStatus(order, now);
  if (status === "cancelled" || status === "expired") return null;
  // At demo kitchen speed (timeScale) several steps land in the same minute; show seconds then,
  // so the timeline still reads as a sequence. At real speed it stays "8:44 PM".
  const minutes = steps.filter((st) => st.at != null).map((st) => formatClock(st.at!));
  const seconds = new Set(minutes).size < minutes.length;
  return (
    <ol aria-label="Order timeline" className={cn("space-y-0", className)}>
      {steps.map((step, i) => (
        <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0" aria-current={step.state === "current" ? "step" : undefined}>
          {i < steps.length - 1 && (
            <span aria-hidden className={cn("absolute left-2.25 top-5 h-[calc(100%-16px)] w-0.5", step.state === "done" ? "bg-primary" : "bg-hairline")} />
          )}
          <span
            aria-hidden
            className={cn(
              "relative z-10 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
              step.state === "done" && "bg-primary text-on-primary",
              step.state === "current" && "border-2 border-mark animate-breathe",
              step.state === "upcoming" && "border-2 border-hairline",
            )}
          >
            {step.state === "done" && <Check size={12} strokeWidth={3} />}
          </span>
          <div className="flex flex-1 items-baseline justify-between gap-3">
            <span className={cn("text-body", step.state === "upcoming" ? "text-fg-2" : "font-medium text-fg")}>{step.label}</span>
            <span className="tnum text-caption text-fg-2">
              {step.at != null ? `${step.estimated ? "about " : ""}${formatClock(step.at, { seconds })}` : ""}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}
