import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { quick } from "@/lib/motion";

export interface ChipProps {
  children: ReactNode;
  /** Selected state → aria-pressed. */
  selected?: boolean;
  onClick?: () => void;
  icon?: LucideIcon;
  /** Count shown after the label (e.g. filter results). */
  count?: number;
  /** filter: tick appears when selected · toggle: fill only */
  variant?: "filter" | "toggle";
  disabled?: boolean;
  className?: string;
}

/**
 * Toggle / filter chip. 36px visual, 44px hit area, aria-pressed.
 * Selected: navy fill in Lobby, gold fill in Auditorium (primary role).
 */
export function Chip({ children, selected = false, onClick, icon: Icon, count, variant = "toggle", disabled, className }: ChipProps) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      whileTap={{ scale: 0.96 }}
      transition={quick}
      className={cn(
        "relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-label",
        "before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']",
        "transition-colors duration-(--dur-quick) ease-snap disabled:opacity-50",
        selected ? "border-transparent bg-primary text-on-primary" : "border-hairline bg-surface text-fg active:bg-tonal",
        className,
      )}
    >
      {variant === "filter" && selected ? (
        <Check size={16} strokeWidth={2} aria-hidden />
      ) : (
        Icon && <Icon size={16} strokeWidth={1.75} aria-hidden />
      )}
      <span>{children}</span>
      {count !== undefined && <span className={cn("tnum", selected ? "opacity-80" : "text-fg-2")}>{count}</span>}
    </motion.button>
  );
}

export interface TagProps {
  children: ReactNode;
  /** accent: gold-soft fill + ink text (Bestseller) · neutral: chrome · on-hero */
  tone?: "accent" | "neutral" | "on-hero";
  icon?: LucideIcon;
  className?: string;
}

/** Small static label (product tag chip, "4 min"). Not interactive. */
export function Tag({ children, tone = "neutral", icon: Icon, className }: TagProps) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2 text-caption font-semibold",
        tone === "accent" && "bg-accent text-on-accent",
        tone === "neutral" && "glass text-fg",
        tone === "on-hero" && "bg-on-hero/10 text-on-hero",
        className,
      )}
    >
      {Icon && <Icon size={12} strokeWidth={2} aria-hidden />}
      {children}
    </span>
  );
}
