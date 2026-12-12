/* Box-office sync (plan §4.10): the header status ("● Synced 7:38 PM · Sync now", simulated),
   the offline banner with Retry, and the review card where each feed change is accepted (feed
   value applied) or kept (our timing pinned as an override). Hovering a change previews it on the
   timeline and load strip. */
import { useMemo } from "react";
import { Check, CloudOff, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { MIN_MS } from "../../data/calendar";
import { screenName } from "../../data/entities";
import type { ShowOverride } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import { useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { Badge, Banner, Panel } from "../../ui";
import { Btn, SILENT, store, withUndo } from "../menu/common";
import { ScreenDot } from "./bits";
import { acceptedOverride, diffState, keptOverride, useFeed, type FeedDiff } from "./feed";
import { useFeedSync } from "./useFeedSync";
import { baseLoad, loadWith, showLabel, timesOf } from "./model";

/* ---------------- header status ---------------- */

export function FeedStatus({ day }: { day: number }) {
  const { st, syncing, sync, lastSync, isToday, offline } = useFeedSync(day);
  if (!isToday)
    return (
      <span className="inline-flex items-center gap-2 text-label text-fg-2">
        <span aria-hidden className="size-2 rounded-full bg-fg-3" />
        Final box-office timings
        <Badge tone="outline" dashed title="The box-office feed is simulated until it goes live">
          Simulated
        </Badge>
      </span>
    );
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <span className="inline-flex items-center gap-2 text-label text-fg">
        {syncing ? (
          <RefreshCw size={16} strokeWidth={1.75} aria-hidden className="text-fg-2 motion-safe:animate-spin" />
        ) : offline ? (
          <CloudOff size={16} strokeWidth={1.75} aria-hidden className="text-danger" />
        ) : (
          <span aria-hidden className="size-2 rounded-full bg-success" />
        )}
        <span className="tnum">{syncing ? "Syncing with the box office…" : offline ? `Feed offline since ${F.clock(st.offlineSince!)}` : `Synced ${F.clock(lastSync)}`}</span>
        {!syncing && !offline && st.note && <span className="text-fg-2">· {st.note}</span>}
      </span>
      <Btn size="sm" variant="outline" icon={RefreshCw} onClick={sync} disabled={syncing} aria-busy={syncing || undefined}>
        {offline ? "Retry" : "Sync now"}
      </Btn>
      <Badge tone="outline" dashed title="The box-office feed is simulated until it goes live">
        Simulated
      </Badge>
    </div>
  );
}

export function OfflineBanner({ day }: { day: number }) {
  const { st, sync, syncing, offline } = useFeedSync(day);
  if (!offline) return null;
  return (
    <Banner tone="warning" title="Box-office feed unreachable" action={{ label: syncing ? "Retrying…" : "Retry", onClick: syncing ? undefined : sync }}>
      since {F.clock(st.offlineSince!)}; showing the last known timings. Your edits still apply and will be checked against the feed when it returns.
    </Banner>
  );
}

/* ---------------- review card ---------------- */

/** The change in words, from what is in force now (or, once settled, from the box-office schedule). */
function describe(ctx: MetricCtx, d: FeedDiff, settled = false) {
  const cur = settled ? timesOf(ctx, d.idx, null) : timesOf(ctx, d.idx);
  const next = timesOf(ctx, d.idx, settled ? { ...d.patch, source: "box-office" } : acceptedOverride(ctx, d));
  const sign = (v: number) => `${v > 0 ? "+" : F.MINUS}${Math.abs(v)} min`;
  if (d.kind === "start")
    return { what: `Start ${F.clock(cur.start)} → ${F.clock(next.start)} (${sign(next.shiftMin - cur.shiftMin)})`, detail: `interval ${F.clock(cur.ivStart)} → ${F.clock(next.ivStart)}`, next };
  if (d.kind === "interval")
    return { what: `Interval ${F.clock(cur.ivStart)} → ${F.clock(next.ivStart)} (${sign(next.offsetMin - cur.offsetMin)})`, detail: `pre-orders release ${F.clock(next.release)}`, next };
  return { what: `Interval ${cur.lenMin} → ${next.lenMin} min`, detail: `ends ${F.clock(cur.end)} → ${F.clock(next.end)}`, next };
}

const lowerFirst = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);

function localPeak(slots: { t: number; ratio: number }[], from: number, to: number) {
  let m = 0;
  for (const s of slots) if (s.t + 5 * MIN_MS > from && s.t < to) m = Math.max(m, s.ratio);
  return m;
}

export function SyncReview({ day, threshold, onPreview }: { day: number; threshold: number; onPreview: (p: { idx: number; ov: ShowOverride } | null) => void }) {
  const { ctx } = useAdminData();
  const kept = useFeed((s) => s.kept);
  const { diffs } = useFeedSync(day);
  const base = useMemo(() => baseLoad(ctx, day), [ctx, day]);

  const rows = useMemo(
    () =>
      diffs
        .map((d) => {
          const state = diffState(ctx, d, kept);
          const ov = acceptedOverride(ctx, d);
          const cur = timesOf(ctx, d.idx);
          const desc = describe(ctx, d);
          const after = loadWith(ctx, day, base, [{ idx: d.idx, ov }]);
          const from = Math.min(cur.ivStart, desc.next.ivStart) - 20 * MIN_MS;
          const to = Math.max(cur.ivEnd, desc.next.ivEnd) + 5 * MIN_MS;
          return { d, state, ov, cur, desc, before: localPeak(base, from, to), after: localPeak(after, from, to) };
        })
        .filter((r) => r.state !== "expired"),
    [diffs, ctx, kept, day, base],
  );
  if (!rows.length) return null;
  const pending = rows.filter((r) => r.state === "pending");
  const resolved = rows.filter((r) => r.state !== "pending");

  const risky = pending.find((r) => r.after > threshold);
  const worst = [...pending].sort((a, b) => b.after - b.before - (a.after - a.before))[0];
  const takeaway = !pending.length
    ? `All ${rows.length} changes from today's feed are settled; timings below are final unless the feed sends more`
    : risky
      ? `Accepting the change to ${showLabel(risky.cur.sh, risky.cur.start)} would push the counter to ${F.pct(risky.after, 0)} of capacity`
      : worst && worst.after > worst.before + 0.005
        ? `None pushes the counter past capacity; the largest lifts the peak around ${showLabel(worst.cur.sh, worst.cur.start)} from ${F.pct(worst.before, 0)} to ${F.pct(worst.after, 0)}`
        : `${pending.length === 1 ? "It adds no" : "None of them adds any"} load at the counter; accepting keeps the app and counter on the box-office times`;

  const accept = (r: (typeof rows)[number]) => {
    const label = `${showLabel(r.cur.sh, r.cur.start)}: ${lowerFirst(r.desc.what)}`;
    withUndo(() => store().setShowOverride(r.d.showId, r.ov, { ...SILENT, label }), `Accepted · ${label}`, `From the box-office feed · ${r.desc.detail}`);
    onPreview(null);
  };
  const keep = (r: (typeof rows)[number]) => {
    const label = `Kept our timing for ${showLabel(r.cur.sh, r.cur.start)}`;
    useFeed.getState().keep(r.d.id);
    withUndo(() => store().setShowOverride(r.d.showId, keptOverride(ctx, r.d), { ...SILENT, label }), label, `Pinned as a local override; the feed's change (${lowerFirst(r.desc.what)}) is ignored`);
    onPreview(null);
  };

  return (
    <Panel
      title={pending.length ? `${pending.length} box-office ${pending.length === 1 ? "change needs" : "changes need"} review` : "Box-office changes reviewed"}
      takeaway={takeaway}
      sources={["BO"]}
      preview
      tableToggle={false}
    >
      <ul className="-mx-2 divide-y divide-hairline" onMouseLeave={() => onPreview(null)}>
        {pending.map((r) => (
          <li
            key={r.d.id}
            className="flex items-center gap-4 rounded-xs px-2 py-2.5 hover:bg-tonal focus-within:bg-tonal"
            onMouseEnter={() => onPreview({ idx: r.d.idx, ov: r.ov })}
            onFocus={() => onPreview({ idx: r.d.idx, ov: r.ov })}
          >
            <div className="flex w-56 shrink-0 items-center gap-2">
              <ScreenDot screen={r.cur.sh.screen} />
              <span className="min-w-0 truncate text-label">
                <span className="font-semibold text-fg">{showLabel(r.cur.sh, r.cur.start)}</span>
                <span className="text-fg-2"> · {screenName(r.cur.sh.screen)}</span>
              </span>
            </div>
            <div className="min-w-0 flex-1 text-label">
              <p className="truncate text-fg tnum">{r.desc.what}</p>
              <p className="truncate text-fg-2 tnum">{r.desc.detail}</p>
            </div>
            <p className={cn("w-44 shrink-0 text-right text-caption tnum", r.after > threshold ? "font-semibold text-danger" : "text-fg-2")}>
              Load around it {F.pct(r.before, 0)} → {F.pct(r.after, 0)}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Btn size="sm" variant="outline" onClick={() => keep(r)} aria-label={`Keep our timing for ${showLabel(r.cur.sh, r.cur.start)}`}>
                Keep ours
              </Btn>
              <Btn size="sm" variant="primary" onClick={() => accept(r)} aria-label={`Accept the box-office change for ${showLabel(r.cur.sh, r.cur.start)}`}>
                Accept
              </Btn>
            </div>
          </li>
        ))}
        {resolved.map((r) => (
          <li key={r.d.id} className="flex items-center gap-4 px-2 py-2 text-label">
            <div className="flex w-56 shrink-0 items-center gap-2">
              <ScreenDot screen={r.cur.sh.screen} />
              <span className="min-w-0 truncate text-fg-2">{showLabel(r.cur.sh, r.cur.start)}</span>
            </div>
            <p className="min-w-0 flex-1 truncate text-fg-2 tnum">Feed: {lowerFirst(describe(ctx, r.d, true).what)}</p>
            <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-fg">
              <Check size={16} strokeWidth={1.75} aria-hidden className="text-success" />
              {r.state === "accepted" ? "Accepted" : "Kept ours"}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
