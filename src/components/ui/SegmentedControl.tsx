import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { emphasis } from "@/lib/motion";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  /** Secondary line, e.g. "+₹30". */
  detail?: string;
  /** Not selectable (e.g. "Ready at interval" once the interval has passed). */
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  /** Accessible group label. */
  label: string;
  className?: string;
}

/** Segmented radio control with a sliding thumb (fulfilment, theme, schedule). */
export function SegmentedControl<T extends string>({ value, onChange, options, label, className }: SegmentedControlProps<T>) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex rounded-sm bg-tonal p-1", className)}>
      {options.map((opt) => {
        const selected = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xs px-2 text-label transition-colors duration-(--dur-quick)",
              selected ? "text-fg" : "text-fg-2",
              opt.disabled && "text-on-disabled",
            )}
          >
            {selected && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={emphasis}
                className="absolute inset-0 rounded-xs bg-surface-raised shadow-raised"
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden />}
              <span className="flex flex-col items-center leading-tight">
                {opt.label}
                {opt.detail && <span className="text-caption font-medium text-fg-2">{opt.detail}</span>}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
