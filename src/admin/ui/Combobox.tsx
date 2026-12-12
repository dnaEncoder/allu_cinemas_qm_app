/* Searchable, grouped picker (Explore's metric pickers, the item picker in What-if).
   Disabled options stay visible with the reason ("Queue wait isn't measured per item"). */
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { Popover } from "./Popover";
import { selectTriggerClasses } from "./styles";
import type { Placement } from "./floating";

export interface ComboOption {
  value: string;
  label: string;
  /** Secondary text (unit, definition snippet). */
  secondary?: string;
  /** Trailing visual (source badges). */
  trailing?: ReactNode;
  /** Extra search terms. */
  keywords?: string;
  disabled?: boolean;
  reason?: string;
}

export interface ComboGroup {
  label: string;
  options: ComboOption[];
}

export interface ComboboxProps {
  /** Accessible name and trigger prefix ("Y", "Item"). */
  label: string;
  showLabel?: boolean;
  value: string | null;
  onChange: (v: string) => void;
  groups: ComboGroup[];
  placeholder?: string;
  searchPlaceholder?: string;
  placement?: Placement;
  className?: string;
  /** Popover width (CSS length). Default 22rem. */
  width?: string;
  /** Text when the search matches nothing. */
  emptyText?: string;
  disabled?: boolean;
}

export function Combobox({
  label,
  showLabel = true,
  value,
  onChange,
  groups,
  placeholder = "Choose",
  searchPlaceholder = "Search",
  placement = "bottom-start",
  className,
  width = "22rem",
  emptyText = "Nothing matches",
  disabled,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const idBase = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const all = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const current = all.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return groups;
    return groups
      .map((g) => ({
        ...g,
        options: g.options.filter((o) => `${o.label} ${o.secondary ?? ""} ${o.keywords ?? ""} ${g.label}`.toLowerCase().includes(t)),
      }))
      .filter((g) => g.options.length);
  }, [groups, q]);
  const enabledFlat = filtered.flatMap((g) => g.options).filter((o) => !o.disabled);

  const optId = (v: string) => `${idBase}-o-${v.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

  const scrollTo = (v: string) => {
    requestAnimationFrame(() => document.getElementById(optId(v))?.scrollIntoView({ block: "nearest" }));
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!enabledFlat.length) return;
      const i = enabledFlat.findIndex((o) => o.value === active);
      const n = e.key === "ArrowDown" ? (i + 1) % enabledFlat.length : (i - 1 + enabledFlat.length) % enabledFlat.length;
      setActive(enabledFlat[n].value);
      scrollTo(enabledFlat[n].value);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = enabledFlat.find((x) => x.value === active) ?? (enabledFlat.length === 1 ? enabledFlat[0] : undefined);
      if (o) {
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
        if (v) {
          setQ("");
          setActive(value);
          if (value) scrollTo(value);
        }
      }}
      role="dialog"
      label={label}
      placement={placement}
      initialFocus={inputRef}
      className="p-0"
      style={{ width }}
      trigger={(p) => (
        <button type="button" {...p} aria-haspopup="listbox" disabled={disabled} className={selectTriggerClasses(false, cn("justify-start", disabled && "opacity-50", className))}>
          {showLabel && <span className="text-fg-2">{label}</span>}
          <span className={cn("min-w-0 flex-1 truncate text-left font-semibold", !current && "font-medium text-fg-3")}>{current?.label ?? placeholder}</span>
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden className="-mr-1 shrink-0 text-fg-2" />
        </button>
      )}
    >
      {({ close }) => (
        <div onKeyDown={onKey}>
          <div className="flex items-center gap-2 border-b border-hairline px-3">
            <Search size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-2" />
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded
              aria-controls={`${idBase}-list`}
              aria-activedescendant={active ? optId(active) : undefined}
              aria-label={`Search ${label.toLowerCase()}`}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(null);
              }}
              placeholder={searchPlaceholder}
              className="h-10 min-w-0 flex-1 bg-transparent text-label font-medium text-fg outline-none placeholder:text-fg-3"
            />
          </div>
          <div ref={listRef} id={`${idBase}-list`} role="listbox" aria-label={label} className="adm-scroll max-h-80 overflow-y-auto p-1">
            {filtered.length === 0 && <p className="px-3 py-6 text-center text-label text-fg-2">{emptyText}</p>}
            {filtered.map((g) => (
              <div key={g.label} role="group" aria-label={g.label}>
                <p className="px-2.5 pt-2.5 pb-1 text-overline text-fg-2">{g.label}</p>
                {g.options.map((o) => {
                  const selected = o.value === value;
                  return (
                    <div
                      key={o.value}
                      id={optId(o.value)}
                      role="option"
                      aria-selected={selected}
                      aria-disabled={o.disabled || undefined}
                      onPointerMove={() => !o.disabled && setActive(o.value)}
                      onClick={() => {
                        if (o.disabled) return;
                        onChange(o.value);
                        close();
                      }}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-xs px-2.5 py-1.5",
                        o.value === active && !o.disabled && "bg-tonal",
                        o.disabled && "cursor-default",
                      )}
                    >
                      <span aria-hidden className="flex size-4 shrink-0 items-center justify-center pt-0.5">
                        {selected && <Check size={16} strokeWidth={2.5} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-label", o.disabled ? "text-on-disabled" : "text-fg")}>{o.label}</span>
                        {(o.secondary || (o.disabled && o.reason)) && (
                          <span className={cn("block text-caption", o.disabled ? "text-fg-2" : "text-fg-2")}>{o.disabled && o.reason ? o.reason : o.secondary}</span>
                        )}
                      </span>
                      {o.trailing && <span className={cn("shrink-0 pt-0.5", o.disabled && "opacity-50")}>{o.trailing}</span>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </Popover>
  );
}
