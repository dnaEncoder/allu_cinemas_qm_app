/* Select (single) and MultiSelect (checkbox options + "All") dropdowns with listbox semantics.
   Used by the shell's Screen / Movie / Channel / Compare filters and page-level pickers. */
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { Popover } from "./Popover";
import type { Placement } from "./floating";
import { selectTriggerClasses } from "./styles";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  /** Secondary text under the label. */
  detail?: string;
  /** Leading visual (series swatch, poster, veg mark…). */
  leading?: ReactNode;
  disabled?: boolean;
  /** Why it's disabled. */
  reason?: string;
}

function useListNav(count: number, initial: number) {
  const [active, setActive] = useState(initial);
  return { active, setActive, move: (d: number) => setActive((a) => (count ? (a + d + count) % count : 0)) };
}

function OptionRow({
  id,
  selected,
  active,
  multi,
  opt,
  onPick,
  onHover,
}: {
  id: string;
  selected: boolean;
  active: boolean;
  multi: boolean;
  opt: SelectOption;
  onPick: () => void;
  onHover: () => void;
}) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      aria-disabled={opt.disabled || undefined}
      onClick={() => !opt.disabled && onPick()}
      onPointerMove={onHover}
      className={cn(
        "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-xs px-2.5 py-1.5 text-label",
        active && !opt.disabled && "bg-tonal",
        opt.disabled ? "cursor-default text-on-disabled" : "text-fg",
      )}
    >
      {multi ? (
        <span
          aria-hidden
          className={cn(
            "flex size-4 shrink-0 items-center justify-center rounded-[5px] border-[1.5px]",
            selected ? "border-primary bg-primary text-on-primary" : "border-fg-3",
          )}
        >
          {selected && <Check size={12} strokeWidth={3} />}
        </span>
      ) : (
        <span aria-hidden className="flex size-4 shrink-0 items-center justify-center">
          {selected && <Check size={16} strokeWidth={2.5} />}
        </span>
      )}
      {opt.leading}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate", selected && !multi && "font-semibold")}>{opt.label}</span>
        {(opt.detail || (opt.disabled && opt.reason)) && (
          <span className="block text-caption font-medium text-fg-2">{opt.disabled && opt.reason ? opt.reason : opt.detail}</span>
        )}
      </span>
    </div>
  );
}

/* ---------- Select (single) ---------- */

export interface SelectProps<T extends string> {
  /** Field name shown in the trigger ("Compare to") and used as the accessible name. */
  label: string;
  /** Show "Label: value" in the trigger (default) or only the value. */
  showLabel?: boolean;
  value: T;
  onChange: (v: T) => void;
  options: SelectOption<T>[];
  placement?: Placement;
  className?: string;
  /** Visual emphasis when the value is non-default. */
  active?: boolean;
  /** Extra content under the list (e.g. a custom-range footer). */
  footer?: (close: () => void) => ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

export function Select<T extends string>({ label, showLabel = true, value, onChange, options, placement = "bottom-start", className, active, footer, icon, disabled }: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const idBase = useId();
  const sel = options.findIndex((o) => o.value === value);
  const nav = useListNav(options.length, Math.max(0, sel));
  const current = options[sel];

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      let i = nav.active;
      for (let k = 0; k < options.length; k++) {
        i = (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
        if (!options[i].disabled) break;
      }
      nav.setActive(i);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const o = options[nav.active];
      if (o && !o.disabled) {
        onChange(o.value);
        setOpen(false);
      }
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) nav.setActive(Math.max(0, sel));
      }}
      role="listbox"
      label={label}
      placement={placement}
      initialFocus="container"
      onKeyDown={onKey}
      className="min-w-52 p-1"
      trigger={(p) => (
        <button type="button" {...p} disabled={disabled} className={selectTriggerClasses(active, cn(disabled && "opacity-50", className))}>
          {icon}
          {showLabel && <span className="text-fg-2">{label}</span>}
          <span className="min-w-0 truncate font-semibold">{current?.label ?? "Choose"}</span>
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden className="-mr-1 shrink-0 text-fg-2" />
        </button>
      )}
    >
      {({ close }) => (
        <div aria-activedescendant={`${idBase}-${nav.active}`}>
          {options.map((o, i) => (
            <OptionRow
              key={o.value}
              id={`${idBase}-${i}`}
              opt={o}
              multi={false}
              selected={o.value === value}
              active={i === nav.active}
              onHover={() => nav.setActive(i)}
              onPick={() => {
                onChange(o.value);
                close();
              }}
            />
          ))}
          {footer && <div className="mt-1 border-t border-hairline pt-1">{footer(close)}</div>}
        </div>
      )}
    </Popover>
  );
}

/* ---------- MultiSelect ---------- */

export interface MultiSelectProps<T extends string> {
  /** Field name: "Screen", "Movie", "Channel". */
  label: string;
  /** Empty array = all. */
  value: T[];
  onChange: (v: T[]) => void;
  options: SelectOption<T>[];
  /** Label of the "All" row and the trigger when nothing is narrowed ("All screens"). */
  allLabel?: string;
  /** Short trigger summary when narrowed; default joins labels ("Screen 1, 3") or "3 selected". */
  summarize?: (selected: SelectOption<T>[]) => string;
  placement?: Placement;
  className?: string;
  disabled?: boolean;
}

export function MultiSelect<T extends string>({
  label,
  value,
  onChange,
  options,
  allLabel = "All",
  summarize,
  placement = "bottom-start",
  className,
  disabled,
}: MultiSelectProps<T>) {
  const idBase = useId();
  const rows: SelectOption<string>[] = [{ value: "__all", label: allLabel }, ...options];
  const nav = useListNav(rows.length, 0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const enabled = options.filter((o) => !o.disabled);
  const isAll = value.length === 0;
  const selected = options.filter((o) => value.includes(o.value));

  const toggle = (v: string) => {
    if (v === "__all") return onChange([]);
    const next = value.includes(v as T) ? value.filter((x) => x !== v) : [...value, v as T];
    // Everything individually chosen (or nothing left) reads as "All".
    onChange(next.length === 0 || next.length === enabled.length ? [] : options.filter((o) => next.includes(o.value)).map((o) => o.value));
  };

  const summary = isAll
    ? allLabel
    : summarize
      ? summarize(selected)
      : selected.length <= 2
        ? selected.map((o) => o.label).join(", ")
        : `${selected.length} selected`;

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      nav.move(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const r = rows[nav.active];
      if (r && !r.disabled) toggle(r.value);
    }
  };

  return (
    <Popover
      role="listbox"
      label={label}
      placement={placement}
      initialFocus="container"
      onKeyDown={onKey}
      className="min-w-60 p-1"
      trigger={(p) => (
        <button type="button" {...p} disabled={disabled} aria-label={`${label}: ${summary}`} className={selectTriggerClasses(!isAll, cn(disabled && "opacity-50", className))}>
          {/* "All screens" names its own dimension; the prefix returns once something is picked. */}
          {!isAll && <span className="text-fg-2">{label}</span>}
          <span className="min-w-0 truncate font-semibold">{summary}</span>
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden className="-mr-1 shrink-0 text-fg-2" />
        </button>
      )}
    >
      <div ref={listRef} aria-multiselectable aria-activedescendant={`${idBase}-${nav.active}`}>
        {rows.map((o, i) => (
          <div key={o.value} className={cn(i === 1 && "mt-1 border-t border-hairline pt-1")}>
            <OptionRow
              id={`${idBase}-${i}`}
              opt={o}
              multi
              selected={o.value === "__all" ? isAll : value.includes(o.value as T)}
              active={i === nav.active}
              onHover={() => nav.setActive(i)}
              onPick={() => toggle(o.value)}
            />
          </div>
        ))}
      </div>
    </Popover>
  );
}
