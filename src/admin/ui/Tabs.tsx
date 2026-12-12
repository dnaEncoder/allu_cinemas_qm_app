/* Tabs: roving focus (← → Home End), underline with a gold mark bar on the active tab.
   Render panels yourself with <TabPanel> using the same idBase. */
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface TabDef<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
  disabled?: boolean;
}

export interface TabsProps<T extends string> {
  tabs: TabDef<T>[];
  value: T;
  onChange: (v: T) => void;
  /** Accessible name of the tab list. */
  label: string;
  /** Links tabs to panels: tab id `${idBase}-tab-${value}`, panel id `${idBase}-panel-${value}`. */
  idBase: string;
  size?: "sm" | "md";
  className?: string;
}

export function Tabs<T extends string>({ tabs, value, onChange, label, idBase, size = "md", className }: TabsProps<T>) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKey = (e: KeyboardEvent) => {
    const list = tabs.filter((t) => !t.disabled);
    const i = list.findIndex((t) => t.value === value);
    let n = -1;
    if (e.key === "ArrowRight") n = (i + 1) % list.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + list.length) % list.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = list.length - 1;
    if (n < 0) return;
    e.preventDefault();
    onChange(list[n].value);
    refs.current[list[n].value]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKey} className={cn("flex min-w-0 items-end gap-5 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-hairline)] [scrollbar-width:none]", className)}>
      {tabs.map((t) => {
        const selected = t.value === value;
        return (
          <button
            key={t.value}
            ref={(el) => {
              refs.current[t.value] = el;
            }}
            id={`${idBase}-tab-${t.value}`}
            role="tab"
            type="button"
            aria-selected={selected}
            aria-controls={`${idBase}-panel-${t.value}`}
            tabIndex={selected ? 0 : -1}
            disabled={t.disabled}
            onClick={() => onChange(t.value)}
            className={cn(
              "relative inline-flex shrink-0 items-center gap-1.5 border-b-2 border-transparent whitespace-nowrap transition-colors duration-(--dur-quick) disabled:text-on-disabled",
              size === "md" ? "h-11 text-label" : "h-9 text-label",
              selected ? "text-fg" : "text-fg-2 hover:text-fg",
            )}
          >
            {t.label}
            {t.count != null && <span className={cn("rounded-full px-1.5 text-caption tnum", selected ? "bg-tonal-strong text-fg" : "bg-tonal text-fg-2")}>{t.count}</span>}
            <span aria-hidden className={cn("absolute inset-x-0 -bottom-0.5 h-0.75 rounded-full", selected ? "bg-mark" : "bg-transparent")} />
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idBase, value, children, className }: { idBase: string; value: string; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`${idBase}-panel-${value}`} aria-labelledby={`${idBase}-tab-${value}`} tabIndex={0} className={cn("outline-none", className)}>
      {children}
    </div>
  );
}
