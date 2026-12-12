/* Admin toasts: a tiny in-memory queue. Rendered by ui/Toasts (<ToastHost/>) in the shell.
   Store actions call showToast() with an Undo action for every edit. */
import { create } from "zustand";

export interface AdminToast {
  id: number;
  tone: "neutral" | "success" | "error";
  title: string;
  detail?: string;
  action?: { label: string; onAction: () => void };
  /** Default 5000 ms; 8000 when there is an action. */
  durationMs?: number;
}

interface ToastState {
  toasts: AdminToast[];
  show: (t: Omit<AdminToast, "id">) => number;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  show: (t) => {
    const id = nextId++;
    // Keep at most 3 on screen; the newest is last.
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

/** Show a toast from anywhere (event handlers, store actions). */
export function showToast(t: Omit<AdminToast, "id">): number {
  return useToasts.getState().show(t);
}
