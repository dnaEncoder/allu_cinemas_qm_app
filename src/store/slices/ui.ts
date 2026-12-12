import type { SliceCreator, Toast, UiSlice } from "../types";
import { uid } from "@/lib/ids";

export const createUiSlice: SliceCreator<UiSlice> = (set) => ({
  toasts: [] as Toast[],
  sheet: null,
  readyAlertOrderId: null,
  cartBump: 0,

  showToast: (t) => {
    const id = uid("t");
    const toast: Toast = {
      id,
      message: t.message,
      tone: t.tone ?? "neutral",
      action: t.action,
      durationMs: t.durationMs ?? (t.action ? 5000 : 3200),
    };
    // queue: keep at most 3 pending; the host shows the first
    set((s) => ({ toasts: [...s.toasts, toast].slice(-3) }));
    return id;
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  openSheet: (spec) => set({ sheet: spec }),

  closeSheet: () => set({ sheet: null }),

  showReadyAlert: (orderId) => set({ readyAlertOrderId: orderId }),

  dismissReadyAlert: () => set({ readyAlertOrderId: null }),
});
