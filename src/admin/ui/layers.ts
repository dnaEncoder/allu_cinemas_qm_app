/* A stack of open overlay layers (popovers, menus, drawers, dialogs) so that Escape and
   outside clicks only affect the topmost layer, and clicks inside a child popover (portalled
   elsewhere in the DOM) never close its parent. */
import { useEffect, useRef } from "react";

const stack: HTMLElement[] = [];

export interface LayerApi {
  /** True when this layer is the topmost open layer. */
  isTop: () => boolean;
  /** True when `target` sits inside this layer or any layer opened after it. */
  containsInSelfOrAbove: (target: Node) => boolean;
}

export function useLayer(open: boolean, ref: React.RefObject<HTMLElement | null>): LayerApi {
  const elRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    if (!el) return;
    elRef.current = el;
    stack.push(el);
    return () => {
      const i = stack.lastIndexOf(el);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [open, ref]);

  return {
    isTop: () => {
      const el = elRef.current ?? ref.current;
      return !!el && stack[stack.length - 1] === el;
    },
    containsInSelfOrAbove: (target: Node) => {
      const el = elRef.current ?? ref.current;
      if (!el) return false;
      const i = stack.lastIndexOf(el);
      if (i < 0) return el.contains(target);
      for (let k = i; k < stack.length; k++) if (stack[k].contains(target)) return true;
      return false;
    },
  };
}
