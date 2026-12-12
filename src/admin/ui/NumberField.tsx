/* Number input with optional ₹ prefix / unit suffix, min/max/step, and inline validation.
   Rejects non-numbers; reports null while empty or invalid. ↑/↓ step the value. */
import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { rangeError } from "./meta";

export interface NumberFieldProps {
  label: string;
  hideLabel?: boolean;
  value: number | null;
  onChange: (v: number | null) => void;
  /** "₹" or any short prefix. */
  prefix?: string;
  /** "%", "g", "min"… */
  suffix?: string;
  min?: number;
  max?: number;
  step?: number;
  /** Decimal places allowed (default 0 for ₹ fields, 2 otherwise). */
  decimals?: number;
  /** External error (takes precedence over built-in range errors). */
  error?: string | null;
  hint?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  size?: "sm" | "md";
  className?: string;
  inputClassName?: string;
  onEnter?: () => void;
  onEscape?: () => void;
  onBlur?: () => void;
}

export function NumberField({
  label,
  hideLabel,
  value,
  onChange,
  prefix,
  suffix,
  min,
  max,
  step = 1,
  decimals,
  error,
  hint,
  placeholder,
  disabled,
  autoFocus,
  size = "md",
  className,
  inputClassName,
  onEnter,
  onEscape,
  onBlur,
}: NumberFieldProps) {
  const id = useId();
  const dp = decimals ?? (prefix === "₹" ? 0 : 2);
  const [raw, setRaw] = useState(value == null ? "" : String(value));
  const [badChar, setBadChar] = useState(false);
  // Keep raw text in sync when the value changes from outside (Undo, reset).
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    const parsed = raw.trim() === "" ? null : Number(raw.replace(/,/g, ""));
    if (parsed !== value) setRaw(value == null ? "" : String(value));
  }

  const commit = (text: string) => {
    const cleaned = text.replace(/[,\s₹]/g, "");
    setRaw(text);
    if (cleaned === "" || cleaned === "-" || cleaned === ".") {
      setBadChar(false);
      onChange(null);
      return;
    }
    const re = dp > 0 ? new RegExp(`^-?\\d*(\\.\\d{0,${dp}})?$`) : /^-?\d*$/;
    if (!re.test(cleaned) || (min != null && min >= 0 && cleaned.startsWith("-"))) {
      setBadChar(true);
      onChange(null);
      return;
    }
    setBadChar(false);
    onChange(Number(cleaned));
  };

  const shown = error ?? (badChar ? (dp === 0 ? "Enter a whole number" : "Enter a number") : rangeError(value, min, max, prefix));
  const errId = `${id}-err`;
  const hintId = `${id}-hint`;

  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className={cn("mb-1 block text-label text-fg", hideLabel && "sr-only")}>
        {label}
      </label>
      <div
        className={cn(
          "flex items-center gap-1 rounded-xs border bg-surface px-2.5 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus",
          size === "md" ? "h-9" : "h-8",
          shown ? "border-danger" : "border-hairline",
          disabled && "opacity-50",
        )}
      >
        {prefix && <span className="text-label text-fg-2">{prefix}</span>}
        <input
          id={id}
          inputMode={dp > 0 ? "decimal" : "numeric"}
          autoComplete="off"
          value={raw}
          disabled={disabled}
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-invalid={!!shown || undefined}
          aria-describedby={shown ? errId : hint ? hintId : undefined}
          onChange={(e) => commit(e.target.value)}
          onBlur={onBlur}
          onKeyDown={(e) => {
            if (e.key === "Enter") onEnter?.();
            else if (e.key === "Escape") onEscape?.();
            else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const base = value ?? min ?? 0;
              let n = base + (e.key === "ArrowUp" ? step : -step) * (e.shiftKey ? 10 : 1);
              if (min != null) n = Math.max(min, n);
              if (max != null) n = Math.min(max, n);
              n = Number(n.toFixed(dp));
              setRaw(String(n));
              setBadChar(false);
              onChange(n);
            }
          }}
          className={cn("min-w-0 flex-1 bg-transparent text-label font-medium tnum text-fg outline-none placeholder:text-fg-3", inputClassName)}
        />
        {suffix && <span className="text-label text-fg-2">{suffix}</span>}
      </div>
      {shown ? (
        <p id={errId} role="alert" className="mt-1 text-caption text-danger">
          {shown}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="mt-1 text-caption text-fg-2">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
