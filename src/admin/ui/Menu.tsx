/* Action menu on top of Popover: roving focus (↑ ↓ Home End), Enter/Space to act, typeahead,
   icons, checked items, disabled items with a reason, separators and headings. */
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Check, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Popover, type PopoverTriggerProps } from "./Popover";
import type { Placement } from "./floating";

export type MenuItem =
  | {
      kind?: "item";
      key: string;
      label: ReactNode;
      icon?: LucideIcon;
      onSelect?: () => void;
      /** Navigate on select (in-app route). */
      href?: string;
      disabled?: boolean;
      /** Why it's disabled (shown under the label). */
      reason?: string;
      danger?: boolean;
      /** Checkable items show a tick when true (column chooser, toggles). */
      checked?: boolean;
      /** Keep the menu open after selecting (checkable items). */
      keepOpen?: boolean;
      shortcut?: string;
      detail?: string;
    }
  | { kind: "separator"; key: string }
  | { kind: "heading"; key: string; label: string };

export interface MenuProps {
  items: MenuItem[];
  trigger: (p: PopoverTriggerProps) => ReactNode;
  /** Accessible name of the menu. */
  label: string;
  placement?: Placement;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function Menu({ items, trigger, label, placement = "bottom-end", className, open, onOpenChange }: MenuProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();

  const enabled = () => Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = enabled();
    if (!list.length) return;
    const i = list.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (e.key === "ArrowDown") next = i < 0 ? 0 : (i + 1) % list.length;
    else if (e.key === "ArrowUp") next = i < 0 ? list.length - 1 : (i - 1 + list.length) % list.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = list.length - 1;
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const k = e.key.toLowerCase();
      const from = i + 1;
      const order = [...list.slice(from), ...list.slice(0, from)];
      const hit = order.find((el) => (el.textContent ?? "").trim().toLowerCase().startsWith(k));
      if (hit) next = list.indexOf(hit);
    }
    if (next >= 0) {
      e.preventDefault();
      list[next].focus();
    }
  };

  return (
    <Popover
      trigger={trigger}
      role="menu"
      label={label}
      placement={placement}
      open={open}
      onOpenChange={onOpenChange}
      onKeyDown={onKeyDown}
      initialFocus={(root) => root.querySelector<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')}
      className={cn("min-w-56 p-1", className)}
    >
      {({ close }) => (
        <div ref={listRef}>
          {items.map((it) => {
            if (it.kind === "separator") return <div key={it.key} role="separator" className="my-1 h-px bg-hairline" />;
            if (it.kind === "heading")
              return (
                <p key={it.key} className="px-2.5 pt-2 pb-1 text-overline text-fg-2">
                  {it.label}
                </p>
              );
            const Icon = it.icon;
            const checkable = it.checked !== undefined;
            const act = () => {
              if (it.disabled) return;
              if (!it.keepOpen) close();
              if (it.href) navigate(it.href);
              it.onSelect?.();
            };
            return (
              <div
                key={it.key}
                role={checkable ? "menuitemcheckbox" : "menuitem"}
                aria-checked={checkable ? it.checked : undefined}
                aria-disabled={it.disabled || undefined}
                tabIndex={-1}
                onClick={act}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    act();
                  }
                }}
                className={cn(
                  "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-xs px-2.5 py-1.5 text-label outline-none",
                  "hover:bg-tonal focus-visible:bg-tonal focus:bg-tonal",
                  it.disabled && "cursor-default text-on-disabled hover:bg-transparent",
                  it.danger && !it.disabled ? "text-danger" : !it.disabled && "text-fg",
                )}
              >
                {checkable ? (
                  <span aria-hidden className="flex size-4 shrink-0 items-center justify-center">
                    {it.checked && <Check size={16} strokeWidth={2.5} />}
                  </span>
                ) : (
                  Icon && <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{it.label}</span>
                  {(it.reason || it.detail) && <span className="block text-caption font-medium text-fg-2">{it.disabled ? it.reason : it.detail}</span>}
                </span>
                {it.shortcut && <span className="text-caption text-fg-3">{it.shortcut}</span>}
              </div>
            );
          })}
        </div>
      )}
    </Popover>
  );
}
