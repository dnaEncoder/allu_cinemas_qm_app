/* Discount edits: one store action each (silent), one specific toast with a single Undo (plan §4.9). */
import type { Dataset, DiscountDef } from "../../data/types";
import * as F from "../../metrics/format";
import { appNow } from "../../state/clock";
import { SILENT, store, withUndo } from "../menu/common";
import { changeSummary, dayWithWeekday, offerText, type DiscountInput } from "./model";

export function createDiscount(ds: Dataset, def: DiscountInput): void {
  const at = appNow();
  const scheduled = def.status === "scheduled";
  withUndo(
    () => store().createDiscount(def, SILENT),
    scheduled ? `${def.code} scheduled` : `${def.code} is live`,
    scheduled ? `${offerText(def)} · starts ${dayWithWeekday(ds, def.startDay)}` : `${offerText(def)} · app orders from ${F.clock(at)} can use it`,
  );
}

export function updateDiscount(ds: Dataset, before: DiscountDef, after: DiscountInput): void {
  const { code, ...patch } = after;
  const at = appNow();
  withUndo(() => store().updateDiscount(code, patch, SILENT), `${code} updated`, `${changeSummary(ds, before, after)} · applies to orders from ${F.clock(at)}`);
}

export function pauseDiscount(code: string): void {
  withUndo(() => store().setDiscountStatus(code, "paused", SILENT), `${code} paused`, "Guests can't apply it until you resume it.");
}

export function resumeDiscount(code: string): void {
  withUndo(() => store().setDiscountStatus(code, "active", SILENT), `${code} resumed`, "App orders can use it again from now.");
}

export function endDiscount(code: string): void {
  withUndo(() => store().setDiscountStatus(code, "ended", SILENT), `${code} ended`, "Its history stays. Duplicate it to run it again.");
}
