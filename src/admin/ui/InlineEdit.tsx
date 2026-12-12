/* Edit a value in place: click (or Enter) to edit, Enter commits, Esc cancels. A pencil appears
   on row hover (rows use the Tailwind `group` class) and on focus; `edited` shows a gold dot. */
import { useState } from "react";
import { Pencil } from "lucide-react";
import { cn } from "@/lib/cn";
import { NumberField } from "./NumberField";
import { rangeError } from "./meta";

export interface InlineEditProps {
  value: string | number;
  /** Commit the new value. Return a string to show it as an error and stay in edit mode. */
  onCommit: (next: string | number) => void | string;
  kind?: "text" | "number";
  /** Display formatter for the resting state. */
  format?: (v: string | number) => string;
  /** Accessible label, e.g. "Price of Classic Popcorn Combo". */
  label: string;
  prefix?: string;
  suffix?: string;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  /** Extra validation; return an error message or null. */
  validate?: (v: string | number) => string | null;
  /** Shows a small gold "edited" dot (until reset). */
  edited?: boolean;
  align?: "left" | "right";
  disabled?: boolean;
  className?: string;
  /** Width of the input while editing (CSS length). */
  inputWidth?: string;
}

export function InlineEdit({
  value,
  onCommit,
  kind = "number",
  format,
  label,
  prefix,
  suffix,
  min,
  max,
  step,
  decimals,
  validate,
  edited,
  align = "right",
  disabled,
  className,
  inputWidth = "7rem",
}: InlineEditProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string | number | null>(value);
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    if (disabled) return;
    setDraft(value);
    setError(null);
    setEditing(true);
  };
  const cancel = () => {
    setEditing(false);
    setError(null);
  };
  const commit = () => {
    if (draft == null || draft === "") {
      setError(kind === "number" ? "Enter a number" : "Can't be empty");
      return;
    }
    if (kind === "number") {
      const re = rangeError(draft as number, min, max, prefix);
      if (re) return setError(re);
    }
    const v = validate?.(draft);
    if (v) return setError(v);
    if (draft === value) return cancel();
    const res = onCommit(draft);
    if (typeof res === "string") return setError(res);
    setEditing(false);
  };

  if (editing) {
    return (
      <div className={cn("inline-block text-left", className)} style={{ width: inputWidth }} onClick={(e) => e.stopPropagation()}>
        {kind === "number" ? (
          <NumberField
            label={label}
            hideLabel
            size="sm"
            value={draft as number | null}
            onChange={(v) => {
              setDraft(v);
              setError(null);
            }}
            prefix={prefix}
            suffix={suffix}
            min={min}
            max={max}
            step={step}
            decimals={decimals}
            error={error}
            autoFocus
            onEnter={commit}
            onEscape={cancel}
            onBlur={() => (draft === value ? cancel() : undefined)}
          />
        ) : (
          <div>
            <input
              aria-label={label}
              autoFocus
              value={String(draft ?? "")}
              onChange={(e) => {
                setDraft(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
                else if (e.key === "Escape") cancel();
              }}
              onBlur={() => (draft === value ? cancel() : undefined)}
              aria-invalid={!!error || undefined}
              className={cn(
                "h-8 w-full rounded-xs border bg-surface px-2.5 text-label font-medium text-fg outline-none focus:outline-2 focus:outline-offset-1 focus:outline-focus",
                error ? "border-danger" : "border-hairline",
              )}
            />
            {error && (
              <p role="alert" className="mt-1 text-caption text-danger">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  const shown = format ? format(value) : `${prefix ?? ""}${value}${suffix ?? ""}`;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        start();
      }}
      aria-label={`${label}: ${shown}. Edit`}
      className={cn(
        "group/ie relative inline-flex h-8 items-center gap-1.5 rounded-xs px-1.5 -mx-1.5 tnum text-fg hover:bg-tonal disabled:pointer-events-none",
        align === "right" ? "flex-row-reverse" : "flex-row",
        className,
      )}
    >
      <Pencil
        size={16}
        strokeWidth={1.75}
        aria-hidden
        className="shrink-0 text-fg-3 opacity-0 transition-opacity group-hover:opacity-100 group-hover/ie:opacity-100 group-focus-visible/ie:opacity-100"
      />
      <span>{shown}</span>
      {edited && (
        <span aria-hidden title="Edited" className="absolute -top-0.5 size-1.5 rounded-full bg-mark" style={align === "right" ? { right: -2 } : { left: -2 }} />
      )}
      {edited && <span className="sr-only">(edited)</span>}
    </button>
  );
}
