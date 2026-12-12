import type { AppNotification } from "@/types";
import type { NotificationsSlice, SliceCreator } from "../types";
import { uid } from "@/lib/ids";
import { appNow } from "../clock";

export const notificationsInitial = (now: number) => ({
  notifications: [
    {
      id: "seed-n-offer",
      kind: "offer",
      title: "Tonight only: Interval Combo for 2",
      body: "Two large popcorn and two drinks for ₹620. Order before the interval and skip the queue.",
      at: now - 25 * 60_000,
      read: false,
      href: "/menu",
    },
    {
      id: "seed-n-welcome",
      kind: "system",
      title: "Welcome to CineFlow",
      body: "Order from your seat and we'll buzz you when it's ready.",
      at: now - 26 * 60_000,
      read: true,
    },
  ] as AppNotification[],
  intervalDealSentFor: null,
});

export const createNotificationsSlice: SliceCreator<NotificationsSlice> = (set, get) => ({
  ...notificationsInitial(Date.now()),

  pushNotification: (n) => {
    const entry: AppNotification = { ...n, id: uid("n"), at: n.at ?? appNow(get()), read: false };
    set((s) => ({ notifications: [entry, ...s.notifications].slice(0, 50) }));
  },

  markNotificationRead: (id) =>
    set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),

  markAllNotificationsRead: () => set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),

  markIntervalDealSent: (anchor) => set({ intervalDealSentFor: anchor }),
});
