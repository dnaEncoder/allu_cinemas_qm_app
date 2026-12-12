import type { ReactNode } from "react";
import type { OrderStatus } from "@/types";
import { cn } from "@/lib/cn";
import { ORDER_STATUS_META } from "@/store/selectors";

export type StatusTone = "neutral" | "info" | "accent" | "success" | "warning" | "danger" | "primary";

export interface StatusChipProps {
  tone?: StatusTone;
  children: ReactNode;
  /** Leading dot (default true). Warning always shows its dot. */
  dot?: boolean;
  /** Breathing dot for live states. */
  live?: boolean;
  className?: string;
}

/* Tinted backgrounds; text stays legible: success/danger use their hue,
   warning uses ink text + warning dot (gold/warning are never text on light). */
const TONES: Record<StatusTone, { chip: string; dot: string }> = {
  neutral: { chip: "bg-tonal text-fg-2", dot: "bg-fg-3" },
  info: { chip: "bg-info-soft text-fg", dot: "bg-info" },
  accent: { chip: "bg-accent-soft text-fg", dot: "bg-mark" },
  success: { chip: "bg-success-soft text-success", dot: "bg-success" },
  warning: { chip: "bg-warning-soft text-fg", dot: "bg-warning" },
  danger: { chip: "bg-danger-soft text-danger", dot: "bg-danger" },
  primary: { chip: "bg-tonal text-fg", dot: "bg-primary" },
};

/** Tinted semantic status chip. */
export function StatusChip({ tone = "neutral", children, dot = true, live, className }: StatusChipProps) {
  const t = TONES[tone];
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold", t.chip, className)}>
      {(dot || tone === "warning") && (
        <span aria-hidden className="relative flex size-1.5">
          {live && <span className={cn("absolute inset-0 rounded-full animate-pulse-ring", t.dot)} />}
          <span className={cn("relative size-1.5 rounded-full", t.dot)} />
        </span>
      )}
      {children}
    </span>
  );
}

/** StatusChip preset for a derived order status. */
export function OrderStatusChip({ status, className }: { status: OrderStatus; className?: string }) {
  const meta = ORDER_STATUS_META[status];
  const live = status === "preparing" || status === "ready" || status === "on_the_way" || status === "awaiting_payment";
  return (
    <StatusChip tone={meta.tone} live={live} className={className}>
      {meta.short}
    </StatusChip>
  );
}
