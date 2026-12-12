/* Show-override edits with Show Timings toast copy (one Undo each). */
import { screenName } from "../../data/entities";
import type { ShowOverride } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import * as F from "../../metrics/format";
import { SILENT, store, withUndo } from "../menu/common";
import { boOf, showLabel, timesOf } from "./model";

/** Commit an interval override and toast "Devara 8:15 PM: interval 9:40 → 9:50 PM" with Undo. */
export function applyInterval(ctx: MetricCtx, idx: number, ov: ShowOverride, how = "Interval moved"): void {
  const sh = ctx.ds.shows[idx];
  const before = timesOf(ctx, idx);
  const after = timesOf(ctx, idx, ov);
  const parts: string[] = [];
  if (after.ivStart !== before.ivStart) parts.push(`${F.clock(before.ivStart)} → ${F.clock(after.ivStart)}`);
  if (after.lenMin !== before.lenMin) parts.push(`${before.lenMin} → ${after.lenMin} min`);
  const label = `${showLabel(sh, before.start)}: interval ${parts.join(", ") || "pinned"}`;
  withUndo(() => store().setShowOverride(sh.id, ov, { ...SILENT, label }), label, `${how} · ${screenName(sh.screen)} · load, alerts and the counter's release time follow`);
}

/** Drop local interval changes, keeping a start time accepted from the box office. */
export function resetInterval(ctx: MetricCtx, idx: number): void {
  const sh = ctx.ds.shows[idx];
  const cur = ctx.showOverrides[sh.id];
  if (!cur) return;
  const before = timesOf(ctx, idx);
  const keep: ShowOverride | null = cur.startShiftMin ? { startShiftMin: cur.startShiftMin, source: "box-office" } : null;
  const after = timesOf(ctx, idx, keep);
  const label = `${showLabel(sh, before.start)}: interval back to ${F.clock(after.ivStart)}`;
  withUndo(() => store().setShowOverride(sh.id, keep, { ...SILENT, label }), label, `Box-office timing restored · ${boOf(sh).lenMin} min interval`);
}

/** The override an editor state produces (null when it matches what is in force). */
export function overrideFor(ctx: MetricCtx, idx: number, offsetMin: number, lenMin: number): ShowOverride | null {
  const cur = timesOf(ctx, idx);
  if (offsetMin === cur.offsetMin && lenMin === cur.lenMin) return null;
  return { ...(cur.ov ?? {}), intervalOffsetMin: offsetMin, intervalLenMin: lenMin, source: "override" };
}
