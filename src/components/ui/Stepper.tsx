import { Minus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { NumberRoll } from "./NumberRoll";

export interface StepperProps {
  value: number;
  onChange: (next: number) => void;
  /** Item name for accessible labels ("Increase Caramel Popcorn"). */
  label: string;
  min?: number;
  max?: number;
  /** md: 44px tall pill · sm: 36px visual, 44px targets */
  size?: "md" | "sm";
  /** tonal (default) · primary (navy/gold fill, used for the card morph) · on-accent (inside gold bars) */
  tone?: "tonal" | "primary" | "on-accent";
  /** Show a trash icon on − when the next step removes the item (min 0). */
  showRemove?: boolean;
  className?: string;
}

const TONES = {
  tonal: "bg-tonal text-on-tonal",
  primary: "bg-primary text-on-primary",
  "on-accent": "bg-on-accent/10 text-on-accent",
};

/** Quantity stepper: pill with − n +, 44px targets, rolling number, live-announced. */
export function Stepper({
  value,
  onChange,
  label,
  min = 0,
  max = 20,
  size = "md",
  tone = "tonal",
  showRemove = true,
  className,
}: StepperProps) {
  const willRemove = showRemove && min === 0 && value <= 1;
  const btn = cn(
    "relative flex items-center justify-center rounded-full transition-transform duration-(--dur-instant) active:scale-90 disabled:opacity-40",
    size === "md" ? "size-11" : "size-9 before:absolute before:-inset-1 before:content-['']",
  );
  const icon = size === "md" ? 18 : 16;
  return (
    <div
      role="group"
      aria-label={`Quantity of ${label}`}
      className={cn("inline-flex items-center rounded-full", TONES[tone], size === "md" ? "h-11" : "h-9", className)}
    >
      <button
        type="button"
        className={btn}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={willRemove ? `Remove ${label}` : `Decrease ${label}`}
      >
        {willRemove ? <Trash2 size={icon - 2} strokeWidth={1.75} aria-hidden /> : <Minus size={icon} strokeWidth={2} aria-hidden />}
      </button>
      <span aria-live="polite" className={cn("min-w-6 text-center", size === "md" ? "text-headline" : "text-label")}>
        <NumberRoll value={value} />
      </span>
      <button
        type="button"
        className={btn}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`Increase ${label}`}
      >
        <Plus size={icon} strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}
