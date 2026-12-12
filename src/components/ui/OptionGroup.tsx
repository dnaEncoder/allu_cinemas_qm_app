import type { KeyboardEvent } from "react";
import { Check } from "lucide-react";
import type { OptionChoice, OptionGroup as OptionGroupDef } from "@/types";
import { cn } from "@/lib/cn";
import { formatDelta, formatINR } from "@/lib/format";
import { groupRequirementLabel } from "@/lib/options";

export interface OptionGroupProps {
  group: OptionGroupDef;
  /** Selected option ids. */
  value: string[];
  onChange: (next: string[]) => void;
  /** Product basePrice: tiles then show absolute prices (Regular ₹270 / Large ₹390). */
  basePrice?: number;
  /** Validation message (replaces the requirement label, announced). */
  error?: string;
  /** Override the data's display hint. */
  display?: "tiles" | "chips" | "rows";
  className?: string;
}

/**
 * One option group of the customise sheet.
 * single → role="radiogroup" with role="radio" items (arrow keys move selection)
 * multi  → role="group" with role="checkbox" items (respects max)
 */
export function OptionGroup({ group, value, onChange, basePrice, error, display, className }: OptionGroupProps) {
  const mode = display ?? group.display ?? (group.type === "single" ? "rows" : "rows");
  const single = group.type === "single";
  const headingId = `og-${group.id}`;
  const atMax = !single && value.length >= group.max;

  const toggle = (opt: OptionChoice) => {
    if (single) {
      if (!value.includes(opt.id) || !group.required) {
        onChange(value.includes(opt.id) ? [] : [opt.id]);
      }
      return;
    }
    if (value.includes(opt.id)) onChange(value.filter((id) => id !== opt.id));
    else if (!atMax) onChange([...value, opt.id]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!single) return;
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    const next = (index + delta + group.options.length) % group.options.length;
    onChange([group.options[next].id]);
    const items = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    items?.[next]?.focus();
  };

  const selectedIndex = group.options.findIndex((o) => value.includes(o.id));

  const itemProps = (opt: OptionChoice, i: number) => {
    const checked = value.includes(opt.id);
    const disabled = !single && !checked && atMax;
    return {
      type: "button" as const,
      role: single ? "radio" : "checkbox",
      "aria-checked": checked,
      "aria-disabled": disabled || undefined,
      tabIndex: single ? (i === (selectedIndex === -1 ? 0 : selectedIndex) ? 0 : -1) : 0,
      onClick: () => toggle(opt),
      onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => onKeyDown(e, i),
      checked,
      disabled,
    };
  };

  return (
    <section className={cn("py-4", className)} aria-labelledby={headingId}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 id={headingId} className="text-headline text-fg">
          {group.name}
        </h3>
        <span className={cn("text-caption", error ? "font-semibold text-danger" : "text-fg-2")} aria-live="polite">
          {error ?? groupRequirementLabel(group)}
        </span>
      </div>

      <div
        role={single ? "radiogroup" : "group"}
        aria-labelledby={headingId}
        aria-required={group.required || undefined}
        aria-invalid={!!error || undefined}
        className={cn(mode === "tiles" && "grid grid-cols-2 gap-3", mode === "chips" && "flex flex-wrap gap-2", mode === "rows" && "-mx-1")}
      >
        {group.options.map((opt, i) => {
          const { checked, disabled, ...p } = itemProps(opt, i);
          if (mode === "tiles") {
            return (
              <button
                key={opt.id}
                {...p}
                className={cn(
                  "relative flex min-h-18 flex-col items-start justify-center rounded-sm border-[1.5px] px-4 py-3 text-left transition-colors duration-(--dur-quick) ease-snap",
                  checked ? "border-mark bg-accent-soft" : "border-hairline bg-surface active:bg-tonal",
                  disabled && "opacity-50",
                )}
              >
                <span className="text-body font-semibold text-fg">{opt.name}</span>
                <span className="price text-label text-fg-2">
                  {basePrice != null ? formatINR(basePrice + opt.priceDelta) : formatDelta(opt.priceDelta) || "Included"}
                </span>
                {checked && (
                  <span aria-hidden className="absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full bg-accent text-on-accent">
                    <Check size={13} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          }
          if (mode === "chips") {
            return (
              <button
                key={opt.id}
                {...p}
                className={cn(
                  "relative inline-flex h-11 items-center gap-1.5 rounded-full border-[1.5px] px-4 text-label transition-colors duration-(--dur-quick) ease-snap",
                  checked ? "border-mark bg-accent-soft text-fg" : "border-hairline bg-surface text-fg active:bg-tonal",
                  disabled && "opacity-50",
                )}
              >
                {checked && <Check size={14} strokeWidth={2.5} aria-hidden className="text-mark" />}
                {opt.name}
                {opt.priceDelta !== 0 && <span className="price text-fg-2">{formatDelta(opt.priceDelta)}</span>}
              </button>
            );
          }
          return (
            <button
              key={opt.id}
              {...p}
              className={cn(
                "flex min-h-13 w-full items-center gap-3 rounded-sm px-1 text-left transition-colors duration-(--dur-instant) active:bg-tonal",
                disabled && "opacity-50",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "flex size-5.5 shrink-0 items-center justify-center border-[1.5px] transition-colors duration-(--dur-quick)",
                  single ? "rounded-full" : "rounded-[6px]",
                  checked ? "border-primary bg-primary text-on-primary" : "border-fg-3 bg-surface",
                )}
              >
                {checked && (single ? <span className="size-2 rounded-full bg-on-primary" /> : <Check size={14} strokeWidth={3} />)}
              </span>
              <span className="flex-1 text-body text-fg">{opt.name}</span>
              {opt.priceDelta !== 0 && <span className="price text-body text-fg-2">{formatDelta(opt.priceDelta)}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
