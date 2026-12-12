import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  /** Right-side slot (e.g. an "Apply" text button). */
  trailing?: ReactNode;
  leading?: ReactNode;
}

/** Text input: 52px, radius 12, hairline border, focus ring in gold. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hideLabel, hint, error, trailing, leading, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={inputId} className={cn("mb-1.5 block text-label text-fg", hideLabel && "sr-only")}>
        {label}
      </label>
      <div
        className={cn(
          "flex h-13 items-center gap-2 rounded-sm border-[1.5px] bg-surface px-3.5 transition-colors duration-(--dur-quick) focus-within:border-focus",
          error ? "border-danger" : "border-hairline",
        )}
      >
        {leading && <span className="flex shrink-0 text-fg-2">{leading}</span>}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className="h-full min-w-0 flex-1 bg-transparent text-body text-fg placeholder:text-fg-3 focus:outline-none"
          {...rest}
        />
        {trailing && <span className="flex shrink-0 items-center">{trailing}</span>}
      </div>
      {error ? (
        <p id={`${inputId}-err`} className="mt-1.5 text-caption text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-caption text-fg-2">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
