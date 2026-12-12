/* Small hover + focus tooltip for controls (not for chart data: charts use ChartTooltip). */
import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Portal } from "./Portal";
import { useFloating, type Placement } from "./floating";

export interface TooltipProps {
  content: ReactNode;
  children: ReactElement;
  placement?: Placement;
  /** ms before showing on hover (focus shows immediately). */
  delay?: number;
  className?: string;
  /** Disable without unmounting. */
  disabled?: boolean;
}

export function Tooltip({ content, children, placement = "top", delay = 350, className, disabled }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const anchor = useRef<HTMLSpanElement | null>(null);
  const floating = useRef<HTMLDivElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pos = useFloating(open, anchor, floating, placement, 6);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const show = (now: boolean) => {
    if (disabled) return;
    if (timer.current) clearTimeout(timer.current);
    if (now) setOpen(true);
    else timer.current = setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(false);
  };

  const child = isValidElement(children) ? cloneElement(children as ReactElement<{ "aria-describedby"?: string }>, { "aria-describedby": open ? id : undefined }) : children;

  return (
    <span
      ref={anchor}
      className="inline-flex"
      onPointerEnter={() => show(false)}
      onPointerLeave={hide}
      onFocus={(e) => e.target.matches(":focus-visible") && show(true)}
      onBlur={hide}
    >
      {child}
      {open && content != null && (
        <Portal>
          <div
            ref={floating}
            id={id}
            role="tooltip"
            style={{ position: "fixed", left: pos.x, top: pos.y, visibility: pos.ready ? "visible" : "hidden" }}
            className={cn(
              "pointer-events-none z-90 max-w-72 rounded-xs border border-hairline bg-surface-raised px-2.5 py-1.5 text-caption text-fg shadow-float",
              className,
            )}
          >
            {content}
          </div>
        </Portal>
      )}
    </span>
  );
}
