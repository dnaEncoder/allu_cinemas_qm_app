/* The simulated box-office feed (plan §4.10 Sync review). Deterministic per (seed, day):
   2–3 changes to tonight's last shows, one more revealed by the first "Sync now", then quiet
   syncs, and on the third attempt the feed times out (offline state with Retry). Decisions are
   derived from the store where possible, so Undo on an Accept brings the change back for review. */
import { create } from "zustand";
import { MIN_MS } from "../../data/calendar";
import { streamFor } from "../../data/rng";
import type { ShowOverride } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import { boOf, isLocked } from "./model";

export type DiffKind = "start" | "interval" | "length";

export interface FeedDiff {
  id: string;
  idx: number;
  showId: string;
  kind: DiffKind;
  /** start/interval: minutes moved; length: new length. */
  value: number;
  /** Fields the feed sets. */
  patch: Partial<ShowOverride>;
}

export type DiffState = "pending" | "accepted" | "kept" | "expired";

/** All the day's feed changes (initial ones first, then the one a sync reveals). */
export function feedDiffs(ctx: MetricCtx, day: number): { initial: FeedDiff[]; extra: FeedDiff | null } {
  const ds = ctx.ds;
  const rng = streamFor(ds.seed, ds.days[day], "bo-feed");
  const shows: number[] = [];
  for (let i = ds.index.showsByDayStart[day]; i < ds.index.showsByDayStart[day + 1]; i++) if (!ds.shows[i].cancelled) shows.push(i);
  shows.sort((a, b) => ds.shows[b].startAt - ds.shows[a].startAt);
  const pool = shows.slice(0, 3);
  const count = rng.chance(0.5) ? 3 : 2;
  const plan: DiffKind[] = [rng.chance(0.6) ? "start" : "interval", "interval", "length"];
  const make = (idx: number, kind: DiffKind, n: number): FeedDiff => {
    const sh = ds.shows[idx];
    const bo = boOf(sh);
    if (kind === "start") {
      const v = rng.pick([5, 10, 10, -5]);
      return { id: `${sh.id}:start:${n}`, idx, showId: sh.id, kind, value: v, patch: { startShiftMin: v } };
    }
    if (kind === "length") return { id: `${sh.id}:length:${n}`, idx, showId: sh.id, kind, value: 20, patch: { intervalLenMin: 20 } };
    const v = rng.pick([5, 5, -5, 10]);
    return { id: `${sh.id}:interval:${n}`, idx, showId: sh.id, kind, value: v, patch: { intervalOffsetMin: bo.offsetMin + v } };
  };
  const initial: FeedDiff[] = [];
  for (let n = 0; n < count && pool.length; n++) initial.push(make(pool[n % pool.length], plan[n], n));
  // The change a sync reveals: on the day's last show, a field no earlier change touched.
  const extra = pool.length ? make(pool[0], plan[0] === "start" ? "length" : "start", 9) : null;
  return { initial, extra };
}

/** The override that results from accepting a diff on top of what is stored. */
export function acceptedOverride(ctx: MetricCtx, d: FeedDiff): ShowOverride {
  const cur = ctx.showOverrides[d.showId];
  return { ...(cur ?? {}), ...d.patch, source: cur?.source === "override" ? "override" : "box-office" };
}

/** Pin what we have now as a local override, so the feed's value is not taken. */
export function keptOverride(ctx: MetricCtx, d: FeedDiff): ShowOverride {
  const cur = ctx.showOverrides[d.showId];
  const bo = boOf(ctx.ds.shows[d.idx]);
  return {
    startShiftMin: cur?.startShiftMin ?? 0,
    intervalOffsetMin: cur?.intervalOffsetMin ?? bo.offsetMin,
    intervalLenMin: cur?.intervalLenMin ?? bo.lenMin,
    source: "override",
  };
}

function matches(ov: ShowOverride | undefined, patch: Partial<ShowOverride>): boolean {
  if (!ov) return false;
  return (Object.keys(patch) as (keyof ShowOverride)[]).every((k) => ov[k] === patch[k]);
}

/* ---------------- session state (per day) ---------------- */

export interface SyncDay {
  attempts: number;
  revealed: boolean;
  lastSync: number | null;
  offlineSince: number | null;
  /** The last sync's result, for the status line. */
  note: string | null;
}

interface FeedState {
  days: Record<number, SyncDay>;
  kept: Record<string, true>;
  syncing: number | null;
  set: (day: number, patch: Partial<SyncDay>) => void;
  keep: (id: string) => void;
  setSyncing: (day: number | null) => void;
}

export const EMPTY_SYNC: SyncDay = { attempts: 0, revealed: false, lastSync: null, offlineSince: null, note: null };

export const useFeed = create<FeedState>((set) => ({
  days: {},
  kept: {},
  syncing: null,
  set: (day, patch) => set((s) => ({ days: { ...s.days, [day]: { ...(s.days[day] ?? EMPTY_SYNC), ...patch } } })),
  keep: (id) => set((s) => ({ kept: { ...s.kept, [id]: true } })),
  setSyncing: (day) => set({ syncing: day }),
}));

export function diffState(ctx: MetricCtx, d: FeedDiff, kept: Record<string, true>): DiffState {
  if (isLocked(ctx, d.idx)) return "expired";
  const ov = ctx.showOverrides[d.showId];
  if (matches(ov, d.patch)) return "accepted";
  if (kept[d.id] && ov?.source === "override") return "kept";
  return "pending";
}

/** When the feed last synced before any manual sync: a few minutes before now (seeded). */
export function autoSyncAt(ctx: MetricCtx, day: number): number {
  const rng = streamFor(ctx.ds.seed, ctx.ds.days[day], "bo-sync");
  const back = 2 + Math.floor(rng.next() * 5);
  return Math.floor((ctx.now - back * MIN_MS) / MIN_MS) * MIN_MS;
}

export const SYNC_MS = 900;

export type SyncOutcome = "reveal" | "quiet" | "offline";

/** Attempt n (1-based): the first reveals the extra change (if any), the third times out. */
export function outcomeOf(attempt: number, hasExtra: boolean): SyncOutcome {
  if (attempt === 1 && hasExtra) return "reveal";
  if (attempt === 3) return "offline";
  return "quiet";
}
