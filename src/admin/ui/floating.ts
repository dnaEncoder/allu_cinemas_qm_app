/* Positioning for popovers, menus and tooltips: fixed positioning against the anchor's
   viewport rect, with flip (to the opposite side) and shift (kept inside the viewport). */
import { useLayoutEffect, useState, type RefObject } from "react";

export type Placement =
  | "bottom-start"
  | "bottom"
  | "bottom-end"
  | "top-start"
  | "top"
  | "top-end"
  | "right-start"
  | "right"
  | "left-start"
  | "left";

export interface FloatingPosition {
  x: number;
  y: number;
  placement: Placement;
  /** Anchor width, for matchWidth. */
  anchorWidth: number;
  ready: boolean;
}

const PAD = 8;

function side(p: Placement): "top" | "bottom" | "left" | "right" {
  return p.split("-")[0] as "top" | "bottom" | "left" | "right";
}
function align(p: Placement): "start" | "center" | "end" {
  const a = p.split("-")[1];
  return a === "start" ? "start" : a === "end" ? "end" : "center";
}
function opposite(p: Placement): Placement {
  const s = side(p);
  const o = s === "top" ? "bottom" : s === "bottom" ? "top" : s === "left" ? "right" : "left";
  const a = p.split("-")[1];
  return (a ? `${o}-${a}` : o) as Placement;
}

function place(a: DOMRect, w: number, h: number, p: Placement, offset: number): { x: number; y: number } {
  const s = side(p);
  const al = align(p);
  let x: number;
  let y: number;
  if (s === "bottom" || s === "top") {
    y = s === "bottom" ? a.bottom + offset : a.top - offset - h;
    x = al === "start" ? a.left : al === "end" ? a.right - w : a.left + a.width / 2 - w / 2;
  } else {
    x = s === "right" ? a.right + offset : a.left - offset - w;
    y = al === "start" ? a.top : al === "end" ? a.bottom - h : a.top + a.height / 2 - h / 2;
  }
  return { x, y };
}

function fits(x: number, y: number, w: number, h: number, vw: number, vh: number, s: string): boolean {
  if (s === "bottom") return y + h <= vh - PAD;
  if (s === "top") return y >= PAD;
  if (s === "right") return x + w <= vw - PAD;
  return x >= PAD;
}

/** Pure: where to put a floating box of size w×h next to anchor rect `a`. */
export function computePosition(a: DOMRect, w: number, h: number, placement: Placement, offset = 8): { x: number; y: number; placement: Placement } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let p = placement;
  let { x, y } = place(a, w, h, p, offset);
  if (!fits(x, y, w, h, vw, vh, side(p))) {
    const alt = opposite(p);
    const q = place(a, w, h, alt, offset);
    if (fits(q.x, q.y, w, h, vw, vh, side(alt))) {
      p = alt;
      x = q.x;
      y = q.y;
    }
  }
  x = Math.min(Math.max(PAD, x), Math.max(PAD, vw - w - PAD));
  y = Math.min(Math.max(PAD, y), Math.max(PAD, vh - h - PAD));
  return { x, y, placement: p };
}

/** Keep a floating element positioned against its anchor while open. */
export function useFloating(
  open: boolean,
  anchor: RefObject<HTMLElement | null>,
  floating: RefObject<HTMLElement | null>,
  placement: Placement,
  offset = 8,
): FloatingPosition {
  const [pos, setPos] = useState<FloatingPosition>({ x: 0, y: 0, placement, anchorWidth: 0, ready: false });

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const f = floating.current;
      const a = anchor.current?.getBoundingClientRect();
      if (!f || !a) return;
      const r = computePosition(a, f.offsetWidth, f.offsetHeight, placement, offset);
      setPos((prev) =>
        prev.ready && prev.x === r.x && prev.y === r.y && prev.placement === r.placement && prev.anchorWidth === a.width
          ? prev
          : { ...r, anchorWidth: a.width, ready: true },
      );
    };
    let raf = requestAnimationFrame(update);
    update();
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    const ro = new ResizeObserver(schedule);
    if (floating.current) ro.observe(floating.current);
    if (anchor.current) ro.observe(anchor.current);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      ro.disconnect();
      setPos((p) => (p.ready ? { ...p, ready: false } : p));
    };
  }, [open, anchor, floating, placement, offset]);

  return pos;
}

/** Focusable descendants, in DOM order. */
export function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => !el.hasAttribute("inert") && el.getAttribute("aria-hidden") !== "true");
}
