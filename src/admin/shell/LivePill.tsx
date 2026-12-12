/* LIVE pill (plan §2.5): pulsing success dot + the app clock. Outside trading hours: "Closed". */
import { useAdminData } from "../metrics/hooks";
import * as F from "../metrics/format";

export function LivePill() {
  const { isLive, now, ctx, ds } = useAdminData();
  if (!isLive) return null;
  const open = ctx.nowMin >= 600 && ctx.nowMin < 26 * 60;
  const firstShow = ds.shows[ds.index.showsByDayStart[ds.today]];
  if (!open)
    return (
      <span className="inline-flex h-8 items-center gap-2 rounded-full bg-tonal px-3 text-label font-semibold text-fg-2">
        <span aria-hidden className="size-2 rounded-full bg-fg-3" />
        Closed{firstShow ? ` · first show ${F.clock(firstShow.startAt)}` : ""}
      </span>
    );
  return (
    <span className="inline-flex h-8 items-center gap-2 rounded-full bg-success-soft px-3 text-label font-semibold text-fg" aria-label={`Live, ${F.clock(now)}`}>
      <span aria-hidden className="relative flex size-2">
        <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
        <span className="relative size-2 rounded-full bg-success" />
      </span>
      LIVE <span className="tnum font-medium text-fg-2">{F.clock(now)}</span>
    </span>
  );
}
