/* Stream C form fields, matching the kit's NumberField: 36px, hairline, label above, error below
   (role=alert, aria-invalid, aria-describedby). Forms focus the first [aria-invalid="true"] on submit. */
import { useId, type KeyboardEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { inputCls } from "./form";

interface ShellProps {
  id: string;
  label: ReactNode;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
  /** Shown on the label row's right (counter, optional tag). */
  aside?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function FieldShell({ id, label, hideLabel, hint, error, aside, required, className, children }: ShellProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className={cn("mb-1 flex items-baseline justify-between gap-2", hideLabel && "sr-only")}>
        <label htmlFor={id} className="text-label text-fg">
          {label}
          {required && <span className="sr-only"> (required)</span>}
        </label>
        {aside && <span className="text-caption text-fg-2 tnum">{aside}</span>}
      </div>
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-1 text-caption text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1 text-caption text-fg-2">
            {hint}
          </p>
        )
      )}
    </div>
  );
}


export interface TextInputProps {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
  placeholder?: string;
  maxLength?: number;
  /** Show "12 / 40" on the label row. */
  counter?: boolean;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Transform as typed (e.g. uppercase codes). */
  transform?: (v: string) => string;
  onEnter?: () => void;
  onBlur?: () => void;
  className?: string;
  inputClassName?: string;
  leading?: ReactNode;
  id?: string;
}

export function TextInput({ label, value, onChange, hideLabel, hint, error, placeholder, maxLength, counter, required, disabled, autoFocus, transform, onEnter, onBlur, className, inputClassName, leading, id: idProp }: TextInputProps) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} hideLabel={hideLabel} hint={hint} error={error} required={required} className={className} aside={counter && maxLength ? `${value.length} / ${maxLength}` : undefined}>
      <div className="relative">
        {leading && <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-label text-fg-2">{leading}</span>}
        <input
          id={id}
          value={value}
          disabled={disabled}
          autoFocus={autoFocus}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!error || undefined}
          aria-required={required || undefined}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(transform ? transform(e.target.value) : e.target.value)}
          onBlur={onBlur}
          onKeyDown={(e) => {
            if (e.key === "Enter" && onEnter) {
              e.preventDefault();
              onEnter();
            }
          }}
          className={cn(inputCls(error, disabled), "h-9", leading && "pl-7", inputClassName)}
        />
      </div>
    </FieldShell>
  );
}

export interface TextAreaProps {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  hint?: ReactNode;
  error?: string | null;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  required?: boolean;
  className?: string;
}

export function TextArea({ label, value, onChange, hint, error, placeholder, maxLength, rows = 3, required, className }: TextAreaProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} required={required} className={className} aside={maxLength ? `${value.length} / ${maxLength}` : undefined}>
      <textarea
        id={id}
        value={value}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={!!error || undefined}
        aria-required={required || undefined}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(inputCls(error), "resize-none py-2 leading-snug")}
      />
    </FieldShell>
  );
}

export interface SegOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  /** Tooltip / reason for a disabled option. */
  title?: string;
}

/** Radio group drawn as a segmented control. Arrow keys move the selection. */
export function Segmented<T extends string>({
  label,
  hideLabel,
  value,
  onChange,
  options,
  size = "md",
  className,
  error,
}: {
  label: string;
  hideLabel?: boolean;
  value: T;
  onChange: (v: T) => void;
  options: SegOption<T>[];
  size?: "sm" | "md";
  className?: string;
  error?: string | null;
}) {
  const id = useId();
  const enabled = options.filter((o) => !o.disabled);
  const onKey = (e: KeyboardEvent) => {
    const i = enabled.findIndex((o) => o.value === value);
    let n = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % enabled.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + enabled.length) % enabled.length;
    if (n < 0) return;
    e.preventDefault();
    onChange(enabled[n].value);
    const root = e.currentTarget as HTMLElement;
    requestAnimationFrame(() => root.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
  };
  return (
    <div className={cn("min-w-0", className)}>
      <p id={`${id}-l`} className={cn("mb-1 text-label text-fg", hideLabel && "sr-only")}>
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={`${id}-l`} aria-invalid={!!error || undefined} onKeyDown={onKey} className={cn("inline-flex max-w-full rounded-xs bg-tonal p-0.5", size === "md" ? "h-9" : "h-8")}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              disabled={o.disabled}
              title={o.title}
              onClick={() => onChange(o.value)}
              className={cn(
                "inline-flex min-w-0 items-center justify-center gap-1.5 rounded-[6px] px-3 text-label whitespace-nowrap transition-colors duration-(--dur-instant)",
                on ? "bg-surface text-fg shadow-raised" : "text-fg-2 hover:text-fg",
                o.disabled && "cursor-not-allowed text-on-disabled hover:text-on-disabled",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** A pressable chip (aria-pressed) for multi-pick sets: tags, day-parts, categories. */
export function ToggleChip({ pressed, onClick, children, disabled, title }: { pressed: boolean; onClick: () => void; children: ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-label whitespace-nowrap transition-colors duration-(--dur-instant)",
        pressed ? "border-primary bg-primary text-on-primary" : "border-hairline bg-surface text-fg hover:bg-tonal",
        disabled && "cursor-not-allowed opacity-50 hover:bg-surface",
      )}
    >
      {pressed && <Check size={14} strokeWidth={2} aria-hidden className="-ml-0.5" />}
      {children}
    </button>
  );
}

/** A labelled row with a control on the right (switches, small fields). */
export function ControlRow({ title, detail, children, className }: { title: ReactNode; detail?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <div className="min-w-0">
        <p className="text-label text-fg">{title}</p>
        {detail && <p className="text-caption text-fg-2">{detail}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** Section heading inside drawers and forms. */
export function FormSection({ title, detail, children, className, aside }: { title: ReactNode; detail?: ReactNode; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-overline text-fg-2">{title}</h3>
          {detail && <p className="mt-0.5 text-caption text-fg-2">{detail}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
