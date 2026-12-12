import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { emphasis } from "@/lib/motion";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible label (visually provided by the row). */
  label: string;
  disabled?: boolean;
  className?: string;
}

/** On/off switch (role="switch"). 44px target. */
export function Switch({ checked, onChange, label, disabled, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-11 w-13 shrink-0 items-center disabled:opacity-50", className)}
    >
      <span
        className={cn(
          "absolute inset-x-0 h-7.5 rounded-full transition-colors duration-(--dur-quick)",
          checked ? "bg-primary" : "bg-tonal-strong",
        )}
      />
      <motion.span
        layout
        transition={emphasis}
        className={cn("relative mx-0.75 size-6 rounded-full bg-ivory-50 shadow-raised", checked && "ml-auto")}
      />
    </button>
  );
}
