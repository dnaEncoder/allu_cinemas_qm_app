import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** surface (default) · muted (inset) · hero (the one navy slab per screen) · accent (gold soft) */
  tone?: "surface" | "muted" | "hero" | "accent";
  /** 0 = flat with hairline (default), 1 = raised shadow (light only). */
  elevation?: 0 | 1;
  /** none · sm 12 · md 16 (default) · lg 20 (hero objects) */
  padding?: "none" | "sm" | "md" | "lg";
  /** md 16 (default) · lg 24 (hero) */
  radius?: "md" | "lg";
  /** Adds press feedback; use when the card is wrapped in a Link/button. */
  interactive?: boolean;
  children?: ReactNode;
}

const TONES = {
  surface: "bg-surface text-fg border border-hairline",
  muted: "bg-surface-muted text-fg",
  hero: "bg-hero text-on-hero border border-hero-hairline",
  accent: "bg-accent-soft text-fg border border-mark/30",
};
const PADDING = { none: "", sm: "p-3", md: "p-4", lg: "p-5" };

/** Card surface. Flat + hairline by default; level-1 shadow with elevation={1}. */
export function Card({
  tone = "surface",
  elevation = 0,
  padding = "md",
  radius = "md",
  interactive,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={cn(
        "relative",
        TONES[tone],
        PADDING[padding],
        radius === "lg" ? "rounded-lg" : "rounded-md",
        elevation === 1 && "shadow-raised",
        interactive &&
          "transition-[transform,box-shadow] duration-(--dur-quick) ease-snap active:scale-[0.985] active:shadow-raised",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
