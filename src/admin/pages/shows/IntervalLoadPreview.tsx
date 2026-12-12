/* The collision preview for one interval: a zoomed load strip around it that redraws as the
   editor steps (current load as a ghost, the change as the area), with a generated sentence. */
import type { ShowOverride } from "../../data/types";
import { useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { LoadStrip } from "./LoadStrip";
import { intervalWindow, showLabel, timesOf } from "./model";
import { useActualLoad } from "./useShowFigures";

export function IntervalLoadPreview({ idx, preview, height = 150, heading = true }: { idx: number; preview: ShowOverride | null; height?: number; heading?: boolean }) {
  const { ctx, ds } = useAdminData();
  const sh = ds.shows[idx];
  const actual = useActualLoad(sh.day);
  const w = intervalWindow(ctx, idx, preview);
  const act = actual.slice(w.k0, w.k1 + 1);
  const name = (x: number) => showLabel(ds.shows[x], timesOf(ctx, x).start);
  return (
    <div>
      {heading && <p className="mb-1 text-label font-semibold text-fg">Counter load around this interval</p>}
      <p className="mb-2 text-label text-fg-2" aria-live="polite">
        {w.peak
          ? `${preview ? "With this change, the" : "The"} peak in its window is ${F.dec1(w.peak.expected)} orders per 5 min at ${F.clock(w.peak.t)}, ${F.pct(w.peak.ratio, 0)} of capacity${w.others.length ? `, shared with ${w.others.map(name).join(" and ")}` : "; no other interval shares that slot"}`
          : "No expected load in this window"}
      </p>
      <LoadStrip
        slots={w.slots}
        preview={w.previewSlots}
        actual={act.some((v) => v != null && v > 0) ? act : null}
        domain={w.domain}
        laneLabels={["000"]}
        now={sh.day === ds.today ? ctx.now : null}
        threshold={ctx.settings.alerts.interval_collision.threshold}
        showName={name}
        height={height}
        peakLabel={false}
      />
    </div>
  );
}
