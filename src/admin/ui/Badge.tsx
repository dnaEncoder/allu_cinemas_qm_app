/* Small static capsule: "New", "Soon", "Estimate", "Projection", "Edited". */
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "accent" | "outline" | "success" | "danger" | "info";

const TONE: Record<BadgeTone, string> = {
  neutral: "bg-tonal text-fg-2",
  /* gold fill with navy text: legal on light (gold is a fill, not text) */
  accent: "bg-accent text-on-accent",
  outline: "border border-hairline text-fg-2",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-fg",
};

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  /** Dashed outline: simulated or projected data. */
  dashed?: boolean;
  className?: string;
  title?: string;
}

export function Badge({ tone = "neutral", children, dashed, className, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-caption font-semibold whitespace-nowrap",
        TONE[tone],
        dashed && "border border-dashed border-fg-3 bg-transparent text-fg-2",
        className,
      )}
    >
      {children}
    </span>
  );
}
