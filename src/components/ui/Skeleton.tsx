import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface SkeletonProps {
  className?: string;
  /** Shape helper; or pass rounded-* in className. */
  shape?: "line" | "block" | "circle";
}

/** Shimmer placeholder in surface-muted. Size it with className (h-4 w-24, aspect-square…). */
export function Skeleton({ className, shape = "block" }: SkeletonProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "block skeleton",
        shape === "line" && "h-3.5 rounded-full",
        shape === "block" && "rounded-sm",
        shape === "circle" && "rounded-full",
        className,
      )}
    />
  );
}

/** Wrapper that announces loading to assistive tech. */
export function SkeletonGroup({ label = "Loading", children, className }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-label={label} aria-busy className={className}>
      {children}
    </div>
  );
}
