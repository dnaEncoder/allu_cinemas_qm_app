/* Collision popover body (plan §4.10): for one 5-minute slot, which intervals overlap, expected
   orders against capacity and the rostered staff behind it, and a computed suggestion with
   "Try it" (applies the move as an override, with Undo). */
import { Lock, Sparkles } from "lucide-react";
import { HOUR_MS } from "../../data/calendar";
import { screenName } from "../../data/entities";
import { useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { StatusLabel } from "../../ui";
import { Btn } from "../menu/common";
import { applyInterval } from "./actions";
import { ScreenDot } from "./bits";
import { SLOT_MS, showLabel, suggestFor, timesOf, type LoadSlot } from "./model";

export function CollisionDetail({
  day,
  slots,
  k,
  threshold,
  onOpenShow,
  onDone,
}: {
  day: number;
  slots: LoadSlot[];
  k: number;
  threshold: number;
  onOpenShow: (idx: number) => void;
  onDone: () => void;
}) {
  const { ctx } = useAdminData();
  const s = slots[k];
  if (!s) return null;
  const hour = Math.floor((s.t - ctx.ds.dayStart[day]) / HOUR_MS);
  const staff = ctx.staffAt(day, hour);
  const over = s.ratio > threshold;
  const sug = suggestFor(ctx, day, slots, k);
  const shows = s.shows.map((i) => timesOf(ctx, i));
  const unlocked = shows.filter((t) => !t.locked);
  const why =
    s.shows.length < 2
      ? s.shows.length
        ? "Only one show is in its interval window here, so there is nothing to separate."
        : "No show is in its interval window in this slot."
      : !unlocked.length
        ? "Every show here has started, so their intervals are locked."
        : "No single 5–15 minute move lowers this peak.";

  return (
    <div className="w-[22rem] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-caption text-fg-2 tnum">
            {F.clock(s.t)} – {F.clock(s.t + SLOT_MS)}
          </p>
          <p className="mt-0.5 text-fg">
            <span className="adm-figure-sm">{F.pct(s.ratio, 0)}</span> <span className="text-label text-fg-2">of counter capacity</span>
          </p>
        </div>
        {over ? (
          <StatusLabel severity={s.ratio > threshold * 1.3 ? "serious" : "warning"} variant="chip" size="sm">
            Over capacity
          </StatusLabel>
        ) : (
          <StatusLabel severity="ok" variant="chip" size="sm">
            Within capacity
          </StatusLabel>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-label">
        <div>
          <dt className="text-caption text-fg-2">Expected orders</dt>
          <dd className="adm-figure-sm text-fg">{F.dec1(s.expected)}</dd>
        </div>
        <div>
          <dt className="text-caption text-fg-2">Capacity per 5 min</dt>
          <dd className="adm-figure-sm text-fg">{F.dec1(s.capacity)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-caption text-fg-2">Rostered at {F.hourLabel(hour)}</dt>
          <dd className="text-fg tnum">
            {staff.counter} counter staff · {staff.runners} {staff.runners === 1 ? "runner" : "runners"}
          </dd>
        </div>
      </dl>

      <div className="mt-3 border-t border-hairline pt-3">
        <p className="text-overline text-fg-2">{shows.length > 1 ? "Overlapping intervals" : "In its interval window"}</p>
        {shows.length ? (
          <ul className="mt-1.5 space-y-1">
            {shows.map((t) => (
              <li key={t.idx}>
                <button type="button" onClick={() => onOpenShow(t.idx)} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-xs px-2 py-1 text-left text-label hover:bg-tonal">
                  <ScreenDot screen={t.sh.screen} />
                  <span className="min-w-0 flex-1 truncate text-fg">
                    {showLabel(t.sh, t.start)} <span className="text-fg-2">· {screenName(t.sh.screen)}</span>
                  </span>
                  <span className="shrink-0 text-fg-2 tnum">
                    {F.clock(t.ivStart)} – {F.clock(t.ivEnd)}
                  </span>
                  {t.locked && <Lock size={16} strokeWidth={1.75} aria-label="Locked: started" className="shrink-0 text-fg-3" />}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-label text-fg-2">None</p>
        )}
      </div>

      <div className="mt-3 rounded-xs bg-surface-muted px-3 py-2.5">
        {sug ? (
          <>
            <p className="flex items-start gap-2 text-label text-fg">
              <Sparkles size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-mark" />
              <span>
                {sug.text} <span className="text-fg-2">(from {F.pct(sug.before, 0)})</span>.
              </span>
            </p>
            <div className="mt-2 flex justify-end">
              <Btn
                variant="primary"
                size="sm"
                onClick={() => {
                  applyInterval(ctx, sug.idx, sug.ov, "Suggested move");
                  onDone();
                }}
              >
                Try it
              </Btn>
            </div>
          </>
        ) : (
          <p className="text-label text-fg-2">{why}</p>
        )}
      </div>
    </div>
  );
}
