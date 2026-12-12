/* Menu edits with specific toast copy and one Undo (store actions called silently). */
import * as F from "../../metrics/format";
import { SILENT, store, withUndo, type ItemRow } from "./common";

export function applyPrice(row: Pick<ItemRow, "id" | "name" | "price" | "cost" | "target">, next: number) {
  const fc = row.cost != null ? row.cost / next : null;
  const detail = row.cost != null ? `Food cost ${F.pct(fc!, 1)} · margin ${F.inr2(next - row.cost)} per unit · live from now` : "Live from now. No recipe yet, so cost and margin aren't known";
  withUndo(() => store().setPrice(row.id, next, SILENT), `${row.name}: ${F.inr(row.price)} → ${F.inr(next)}`, detail);
}

export function setAvailability(row: Pick<ItemRow, "id" | "name">, available: boolean, soldOutUntil?: number) {
  withUndo(
    () => store().setAvailable(row.id, available, { ...SILENT, soldOutUntil }),
    available ? `${row.name} is available again` : `${row.name} marked unavailable`,
    available ? "Guests can order it from now" : soldOutUntil ? `Guests see "Back at ${F.clock(soldOutUntil)}"` : "Guests see it as sold out",
  );
}

export function archiveItem(row: Pick<ItemRow, "id" | "name">, archived: boolean) {
  withUndo(
    () => store().archiveProduct(row.id, archived, SILENT),
    archived ? `${row.name} archived` : `${row.name} restored`,
    archived ? "Hidden from the guest app and Menu. Its sales history stays in reports" : "Back on the menu and available to guests",
  );
}
