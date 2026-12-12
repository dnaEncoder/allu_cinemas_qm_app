/**
 * Sheet registry. To add a sheet:
 * 1. add a variant to `SheetSpec` in src/store/types.ts
 * 2. create src/sheets/<Name>Sheet.tsx exporting a component taking SheetComponentProps<"<type>">
 * 3. add a loader below. Open it anywhere with useAppStore.getState().openSheet({ type: "<type>", ... }).
 *
 * Sheets are code-split (React.lazy). SheetHost renders each inside <Suspense>, and
 * the Shell calls prefetchSheets() on idle, so the first open doesn't wait on the network.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { SheetType } from "@/store/types";
import type { SheetComponentProps } from "./types";

const loaders = {
  product: () => import("./ProductSheet").then((m) => ({ default: m.ProductSheet })),
  payment: () => import("./PaymentSheet").then((m) => ({ default: m.PaymentSheet })),
  offers: () => import("./OffersSheet").then((m) => ({ default: m.OffersSheet })),
  help: () => import("./HelpSheet").then((m) => ({ default: m.HelpSheet })),
  seat: () => import("./SeatSheet").then((m) => ({ default: m.SeatSheet })),
  "sign-in": () => import("./SignInSheet").then((m) => ({ default: m.SignInSheet })),
} satisfies { [K in SheetType]: () => Promise<{ default: ComponentType<SheetComponentProps<K>> }> };

export const SHEETS: { [K in SheetType]: LazyExoticComponent<ComponentType<SheetComponentProps<K>>> } = {
  product: lazy(loaders.product),
  payment: lazy(loaders.payment),
  offers: lazy(loaders.offers),
  help: lazy(loaders.help),
  seat: lazy(loaders.seat),
  "sign-in": lazy(loaders["sign-in"]),
};

/** Warm every sheet chunk (called on idle by the Shell). */
export function prefetchSheets(): void {
  for (const load of Object.values(loaders)) load().catch(() => {});
}
