/* ==========================================================================
   The CineFlow store: one Zustand store, composed from slices, persisted.
   Import `useAppStore` for state/actions, hooks from "@/store/hooks",
   and pure selectors from "@/store/selectors".
   ========================================================================== */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AppState } from "./types";
import { createSessionSlice, sessionInitial } from "./slices/session";
import { cartInitial, createCartSlice } from "./slices/cart";
import { createOrdersSlice } from "./slices/orders";
import { createLoyaltySlice, loyaltyInitial } from "./slices/loyalty";
import { createNotificationsSlice, notificationsInitial } from "./slices/notifications";
import { createUserSlice, userInitial } from "./slices/user";
import { createGroupSlice, groupInitial } from "./slices/group";
import { createUiSlice } from "./slices/ui";
import { createDemoSlice } from "./slices/demo";
import { seedOrders } from "./seed";
import { appNow } from "./clock";

export const STORAGE_KEY = "cineflow:house-lights";
export const STORE_VERSION = 1;
/** Dispatched on window by resetEverything so module-level caches outside the store can drop their data. */
export const RESET_EVENT = "cineflow:reset";

/** Every persisted data field with its first-run value. */
function initialData(now: number) {
  return {
    ...sessionInitial(),
    ...cartInitial(),
    orders: seedOrders(now),
    ...loyaltyInitial(now),
    ...notificationsInitial(now),
    ...userInitial(),
    ...groupInitial(),
    forcePaymentFailure: false,
  };
}

type PersistedData = ReturnType<typeof initialData>;
const PERSISTED_KEYS = Object.keys(initialData(0)) as (keyof PersistedData)[];

export const useAppStore = create<AppState>()(
  persist(
    (...a) => {
      const [set] = a;
      return {
        ...createSessionSlice(...a),
        ...createCartSlice(...a),
        ...createOrdersSlice(...a),
        ...createLoyaltySlice(...a),
        ...createNotificationsSlice(...a),
        ...createUserSlice(...a),
        ...createGroupSlice(...a),
        ...createUiSlice(...a),
        ...createDemoSlice(...a),
        // seed data needs `now`
        orders: seedOrders(Date.now()),

        resetEverything: () => {
          useAppStore.persist.clearStorage();
          // Side lists (recent searches, notify-me, last UPI app) live under their own keys.
          try {
            for (const key of Object.keys(localStorage)) if (key.startsWith("cineflow:")) localStorage.removeItem(key);
          } catch {
            /* storage unavailable */
          }
          window.dispatchEvent(new Event(RESET_EVENT));
          set({
            ...initialData(Date.now()),
            toasts: [],
            sheet: null,
            readyAlertOrderId: null,
            demoOpen: false,
          });
        },
      };
    },
    {
      name: STORAGE_KEY,
      version: STORE_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => {
        const out: Partial<PersistedData> = {};
        for (const key of PERSISTED_KEYS) (out as Record<string, unknown>)[key] = state[key];
        return out as PersistedData;
      },
      migrate: (persisted, version) => {
        // v1 is the first House Lights schema. Unknown/older shapes start fresh.
        if (version !== STORE_VERSION || typeof persisted !== "object" || persisted === null) {
          return initialData(Date.now()) as unknown as AppState;
        }
        return persisted as AppState;
      },
    },
  ),
);

/** App time now (real time + demo clock offset). Use in event handlers; in render use `useNow()`. */
export function getNow(): number {
  return appNow(useAppStore.getState());
}

export type { AppState } from "./types";
