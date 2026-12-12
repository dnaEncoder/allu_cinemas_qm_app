/* Anchored popover: portal, flip/shift, Escape + outside click, focus in on open and back
   to the trigger on close. Controlled (open/onOpenChange) or uncontrolled (defaultOpen). */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { Portal } from "./Portal";
import { focusables, useFloating, type Placement } from "./floating";
import { useLayer } from "./layers";

export interface PopoverTriggerProps {
  ref: (el: HTMLElement | null) => void;
  onClick: () => void;
  "aria-expanded": boolean;
  "aria-haspopup": "dialog" | "menu" | "listbox";
  "aria-controls": string;
}

export interface PopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Render the trigger; spread the props onto a button (the ref is the anchor). */
  trigger?: (p: PopoverTriggerProps) => ReactNode;
  /** Or anchor to an existing element (controlled use). */
  anchorRef?: RefObject<HTMLElement | null>;
  placement?: Placement;
  offset?: number;
  /** Make the popover at least as wide as the anchor. */
  matchWidth?: boolean;
  role?: "dialog" | "menu" | "listbox";
  /** Accessible name of the popover. */
  label?: string;
  /** Where focus goes on open (default: first focusable). */
  initialFocus?: "first" | "container" | "none" | RefObject<HTMLElement | null> | ((root: HTMLElement) => HTMLElement | null | undefined);
  closeOnOutside?: boolean;
  className?: string;
  style?: CSSProperties;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode | ((api: { close: () => void }) => ReactNode);
}

export function Popover({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  trigger,
  anchorRef,
  placement = "bottom-start",
  offset = 8,
  matchWidth,
  role = "dialog",
  label,
  initialFocus = "first",
  closeOnOutside = true,
  className,
  style,
  onKeyDown,
  children,
}: PopoverProps) {
  const [inner, setInner] = useState(defaultOpen);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : inner;
  const id = useId();
  const [ownAnchorEl, setOwnAnchorEl] = useState<HTMLElement | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    anchor.current = anchorRef?.current ?? ownAnchorEl;
  });
  const floating = useRef<HTMLDivElement | null>(null);
  const layer = useLayer(open, floating);
  const pos = useFloating(open, anchor, floating, placement, offset);

  const setOpen = useCallback(
    (v: boolean) => {
      if (!controlled) setInner(v);
      onOpenChange?.(v);
    },
    [controlled, onOpenChange],
  );
  const close = useCallback(() => setOpen(false), [setOpen]);

  // Focus in on open; back to the anchor on close (only if focus was inside or lost).
  const focusRef = useRef(initialFocus);
  useLayoutEffect(() => {
    focusRef.current = initialFocus;
  });
  useEffect(() => {
    if (!open) return;
    const f = floating.current;
    const raf = requestAnimationFrame(() => {
      if (!f) return;
      const initialFocus = focusRef.current;
      if (initialFocus === "none") return;
      if (initialFocus === "container") f.focus({ preventScroll: true });
      else if (initialFocus === "first") (focusables(f)[0] ?? f).focus({ preventScroll: true });
      else if (typeof initialFocus === "function") (initialFocus(f) ?? f).focus({ preventScroll: true });
      else initialFocus.current?.focus({ preventScroll: true });
    });
    const a = anchor.current;
    return () => {
      cancelAnimationFrame(raf);
      const active = document.activeElement;
      if (a && (!active || active === document.body || f?.contains(active))) a.focus({ preventScroll: true });
    };
  }, [open, anchor]);

  // Outside click and Escape (topmost layer only).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!closeOnOutside) return;
      const t = e.target as Node;
      if (anchor.current?.contains(t)) return;
      if (layer.containsInSelfOrAbove(t)) return;
      close();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && layer.isTop()) {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, closeOnOutside, close, anchor, layer]);

  const triggerProps: PopoverTriggerProps = {
    ref: setOwnAnchorEl,
    onClick: () => setOpen(!open),
    "aria-expanded": open,
    "aria-haspopup": role,
    "aria-controls": id,
  };

  return (
    <>
      {trigger?.(triggerProps)}
      {open && (
        <Portal>
          <motion.div
            ref={floating}
            initial={{ opacity: 0, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: [0.2, 0.8, 0.2, 1] }}
            id={id}
            role={role}
            aria-label={label}
            tabIndex={-1}
            data-adm-floating=""
            onKeyDown={onKeyDown}
            style={{
              position: "fixed",
              left: pos.x,
              top: pos.y,
              minWidth: matchWidth ? pos.anchorWidth : undefined,
              visibility: pos.ready ? "visible" : "hidden",
              ...style,
            }}
            className={cn(
              "z-70 rounded-sm border border-hairline bg-surface-raised text-fg shadow-float outline-none",
              className,
            )}
          >
            {typeof children === "function" ? children({ close }) : children}
          </motion.div>
        </Portal>
      )}
    </>
  );
}
