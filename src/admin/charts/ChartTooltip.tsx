/* The shared chart tooltip: a portal to document.body, positioned by pointer (client coords)
   with edge flipping. Content is React nodes only. Value leads, series name follows. */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

export interface TooltipAnchor {
  x: number;
  y: number;
}

export function ChartTooltip({ anchor, children, className }: { anchor: TooltipAnchor | null; children?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!anchor || !ref.current) {
      setPos(null);
      return;
    }
    const el = ref.current;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 14;
    let left = anchor.x + gap;
    if (left + w > vw - 8) left = anchor.x - gap - w;
    if (left < 8) left = Math.max(8, Math.min(vw - w - 8, anchor.x - w / 2));
    let top = anchor.y - h - gap;
    if (top < 8) top = anchor.y + gap;
    if (top + h > vh - 8) top = Math.max(8, vh - h - 8);
    setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
  }, [anchor, children]);

  if (!anchor || children == null) return null;
  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className={cn(
        "pointer-events-none fixed z-[70] max-w-80 min-w-36 rounded-sm border border-hairline bg-surface-raised px-3 py-2.5 text-fg shadow-float",
        className,
      )}
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      {children}
    </div>,
    document.body,
  );
}

export function TipTitle({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-caption text-fg-2">{children}</p>;
}

/** A tooltip row: short key (line stroke, rect or dot) in the series colour, value first, name after. */
export function TipRow({
  color,
  swatch = "line",
  value,
  label,
  sub,
  muted,
}: {
  color?: string;
  swatch?: "line" | "rect" | "dot" | "none";
  value: ReactNode;
  label?: ReactNode;
  sub?: ReactNode;
  muted?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-2 py-0.5">
      {swatch !== "none" && color && (
        <span
          aria-hidden
          className={cn(
            "shrink-0 self-center",
            swatch === "line" && "h-0.5 w-3 rounded-full",
            swatch === "rect" && "size-2.5 rounded-[3px]",
            swatch === "dot" && "size-2.5 rounded-full",
          )}
          style={{ background: color }}
        />
      )}
      <span className={cn("text-label tnum", muted ? "text-fg-2" : "text-fg")}>{value}</span>
      {label != null && <span className="min-w-0 truncate text-caption text-fg-2">{label}</span>}
      {sub != null && <span className="ml-auto pl-2 text-caption tnum text-fg-2">{sub}</span>}
    </div>
  );
}

/** Secondary line under the rows (compare value, delta, notes). */
export function TipNote({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 border-t border-hairline pt-1.5 text-caption text-fg-2">{children}</p>;
}
