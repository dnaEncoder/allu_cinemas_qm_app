/* Checkbox: 16px box, bold check, "mixed" state. Label optional (hideLabel keeps it for AT). */
import { useId } from "react";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/cn";

export interface CheckboxProps {
  checked: boolean | "mixed";
  onChange: (checked: boolean) => void;
  label: string;
  hideLabel?: boolean;
  disabled?: boolean;
  className?: string;
  /** Secondary line under the label. */
  detail?: string;
}

export function Checkbox({ checked, onChange, label, hideLabel, disabled, className, detail }: CheckboxProps) {
  const id = useId();
  const on = checked === true || checked === "mixed";
  return (
    <label htmlFor={id} className={cn("inline-flex cursor-pointer items-start gap-2.5 select-none", disabled && "cursor-default opacity-50", className)}>
      <span className="relative mt-px flex size-4 shrink-0 items-center justify-center">
        <input
          id={id}
          type="checkbox"
          className="peer absolute inset-0 m-0 cursor-pointer opacity-0"
          checked={checked === true}
          ref={(el) => {
            if (el) el.indeterminate = checked === "mixed";
          }}
          aria-checked={checked === "mixed" ? "mixed" : checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          aria-label={hideLabel ? label : undefined}
        />
        <span
          aria-hidden
          className={cn(
            "pointer-events-none flex size-4 items-center justify-center rounded-[5px] border-[1.5px] transition-colors duration-(--dur-instant) peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
            on ? "border-primary bg-primary text-on-primary" : "border-fg-3 bg-surface",
          )}
        >
          {checked === "mixed" ? <Minus size={12} strokeWidth={3} /> : checked ? <Check size={12} strokeWidth={3} /> : null}
        </span>
      </span>
      {!hideLabel && (
        <span className="leading-tight">
          <span className="text-label text-fg">{label}</span>
          {detail && <span className="block text-caption text-fg-2">{detail}</span>}
        </span>
      )}
    </label>
  );
}
