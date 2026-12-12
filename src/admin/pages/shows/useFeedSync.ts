/* The box-office sync for one day: status, "Sync now" (900 ms, then a result), offline/Retry,
   and the feed changes revealed so far. State is per session (useFeed). */
import { useMemo } from "react";
import { useAdminData } from "../../metrics/hooks";
import { EMPTY_SYNC, SYNC_MS, autoSyncAt, feedDiffs, outcomeOf, useFeed } from "./feed";

export function useFeedSync(day: number) {
  const { ctx } = useAdminData();
  const st = useFeed((s) => s.days[day]) ?? EMPTY_SYNC;
  const syncing = useFeed((s) => s.syncing === day);
  const { initial, extra } = useMemo(() => feedDiffs(ctx, day), [ctx, day]);
  const isToday = day === ctx.ds.today;
  const lastSync = st.lastSync ?? autoSyncAt(ctx, day);
  const now = ctx.now;

  const sync = () => {
    const f = useFeed.getState();
    if (f.syncing != null) return;
    const cur = f.days[day] ?? EMPTY_SYNC;
    const attempt = cur.attempts + 1;
    const wasOffline = cur.offlineSince != null;
    f.setSyncing(day);
    window.setTimeout(() => {
      const g = useFeed.getState();
      g.setSyncing(null);
      if (wasOffline) {
        g.set(day, { attempts: attempt, offlineSince: null, lastSync: now, note: "Back online · no new changes" });
        return;
      }
      const out = outcomeOf(attempt, !!extra && !cur.revealed);
      if (out === "offline") g.set(day, { attempts: attempt, offlineSince: now, note: null });
      else if (out === "reveal") g.set(day, { attempts: attempt, revealed: true, lastSync: now, note: "1 new change" });
      else g.set(day, { attempts: attempt, lastSync: now, note: "No new changes" });
    }, SYNC_MS);
  };

  const diffs = isToday ? [...initial, ...(st.revealed && extra ? [extra] : [])] : [];
  return { st, syncing, sync, lastSync, diffs, isToday, offline: isToday && st.offlineSince != null };
}
