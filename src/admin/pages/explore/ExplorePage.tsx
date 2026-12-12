/* /admin/explore: Explore & Compare (plan §4.6). Any variable against any other, across the guest
   app, the counter, the box office and the (simulated) cameras. The left rail builds the view; the
   canvas shows the chart, the finding in words and the data. Every choice lives in the URL. */
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BarChart3, Grid3x3, LineChart as LineIcon, ScatterChart, type LucideIcon } from "lucide-react";
import "../footfall/streamMetrics";
import { cn } from "@/lib/cn";
import { SourceBadges } from "../../ui";
import { useAdminData, useStaleClass } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { getMetric } from "../../metrics/registry";
import type { Grain } from "../../metrics/types";
import type { SourceId } from "../../data/types";
import { CHANNELS, movieShort, screenName } from "../../data/entities";
import { showToast } from "../../state/toast";
import { ShowDrawer } from "../shared/ShowDrawer";
import { IntervalDrawer } from "../shared/IntervalDrawer";
import { ItemDrawer } from "../shared/ItemDrawer";
import { Builder } from "./Builder";
import { CanvasCard, CanvasHeader, CanvasMessage, type HeadProps } from "./Canvas";
import { BREAK_DIMS, GRID_DIMS, POINT_GRAINS, STARTERS, autoTitle, changeSentence, grainNoun, withArticle, metricName, metricOk, normalise, starterOf, validAt, type Starter } from "./catalog";
import { useSavedViews } from "./saved";
import { DEFAULTS, EMPTY, parseEx, writeEx, type ExMode, type ExState } from "./url";
import { RelView } from "./RelView";
import { TrendView } from "./TrendView";
import { BreakView } from "./BreakView";
import { GridView } from "./GridView";
import { SliceDrawer } from "./SliceDrawer";

const MODE_ICON: Record<ExMode, LucideIcon> = { rel: ScatterChart, trend: LineIcon, break: BarChart3, grid: Grid3x3 };
const OPENABLE: Grain[] = ["show", "interval", "item", "day", "week"];

/** Carry chosen metrics across a mode switch and pick a dimension they work at. */
function carry(cur: ExState, mode: ExMode): ExState {
  if (cur.mode === mode) return cur;
  const pool = [...new Set([cur.y, cur.x, ...cur.ms].filter((v): v is string => metricOk(v)))];
  const next: ExState = { ...cur, mode };
  if (mode === "trend") next.ms = cur.ms.length ? cur.ms : pool.slice(0, 2);
  else if (mode === "rel") {
    next.y = cur.y ?? pool[0] ?? null;
    next.x = cur.x ?? pool.find((p) => p !== next.y) ?? null;
  } else next.y = cur.y ?? pool[0] ?? null;
  const fits = (g: Grain) => [next.y, mode === "rel" ? next.x : null].every((m) => !m || validAt(m, [g]));
  // Keep the current dimension when it is allowed and the metrics work there; otherwise take the first that does.
  const pick = (list: Grain[], cur: Grain, fallback: Grain, not?: Grain) =>
    list.includes(cur) && fits(cur) && cur !== not ? cur : list.find((g) => fits(g) && g !== not) ?? (list.includes(cur) && cur !== not ? cur : fallback);
  if (mode === "rel") next.by = pick(POINT_GRAINS, next.by, "show");
  if (mode === "break") next.by = pick(BREAK_DIMS, next.by, DEFAULTS.break.by as Grain);
  if (mode === "grid") {
    next.by = pick(GRID_DIMS, next.by, "weekday");
    next.by2 = pick(GRID_DIMS, next.by2, next.by === "hourOfDay" ? "weekday" : "hourOfDay", next.by);
  }
  return next;
}

export default function ExplorePage() {
  const d = useAdminData();
  const { ds, filters } = d;
  const stale = useStaleClass();
  const [sp, setSp] = useSearchParams();
  const raw = useMemo(() => parseEx(sp), [sp]);
  // URLs pasted from elsewhere may carry stale ids or grains; show the consistent version.
  const s = useMemo(() => normalise(raw, d.grain).state, [raw, d.grain]);
  const addView = useSavedViews((v) => v.add);

  /* ---- writes ---- */
  const commit = useCallback(
    (next: ExState, why?: string) => {
      const before = new URLSearchParams(sp);
      const n = normalise(next, d.grain);
      setSp((prev) => writeEx(prev, n.state), { replace: true });
      if (n.changes.length) {
        showToast({
          tone: "neutral",
          title: why ?? "Changed to keep the chart valid",
          detail: n.changes.map(changeSentence).join(" "),
          action: { label: "Undo", onAction: () => setSp(before, { replace: true }) },
        });
      }
    },
    [sp, setSp, d.grain],
  );

  const onChange = (patch: Partial<ExState>) => {
    const cur: ExState = { ...s, mode: s.mode ?? "rel" };
    const base = patch.mode && patch.mode !== cur.mode ? carry(cur, patch.mode) : cur;
    const { mode: _m, ...rest } = patch;
    void _m;
    const next: ExState = { ...base, ...rest };
    let why: string | undefined;
    if (patch.by && patch.by !== s.by) why = `Each ${next.mode === "rel" ? "point" : "row"} is now ${withArticle(grainNoun(patch.by, 1))}`;
    else if (patch.by2 && patch.by2 !== s.by2) why = `Columns are now ${grainNoun(patch.by2)}`;
    else if (patch.tg && patch.tg !== s.tg) why = `Time step changed`;
    else if (patch.mode && patch.mode !== s.mode) why = `Switched mode`;
    commit(next, why);
  };

  const applyStarter = (st: Starter) => {
    const next: ExState = { ...EMPTY, ...DEFAULTS[st.state.mode], ...st.state, ms: st.state.ms ?? [], opts: st.state.opts ?? [], t: null } as ExState;
    setSp((prev) => writeEx(prev, normalise(next, d.grain).state), { replace: false });
  };

  /* ---- drawers ---- */
  const [showIdx, setShowIdx] = useState<number | null>(null);
  const [intervalIdx, setIntervalIdx] = useState<number | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [slice, setSlice] = useState<{ grain: "day" | "week"; key: string } | null>(null);
  const onOpen = (g: Grain, key: string) => {
    if (g === "show") setShowIdx(Number(key));
    else if (g === "interval") setIntervalIdx(Number(key));
    else if (g === "item") setItemId(key);
    else if (g === "day" || g === "week") setSlice({ grain: g, key });
  };
  const canOpen = (g: Grain) => OPENABLE.includes(g);

  /* ---- header ---- */
  const metrics = s.mode === "trend" ? s.ms : s.mode === "rel" ? [s.y, s.x, s.sz] : [s.y];
  const defs = metrics.filter((m): m is string => metricOk(m)).map((m) => getMetric(m));
  const sources = [...new Set(defs.flatMap((x) => x.sources))] as SourceId[];
  const auto = autoTitle(s);
  const scr = filters.screens.length ? filters.screens.map((x) => screenName(x)).join(", ") : "All screens";
  const mov = filters.movies.length ? filters.movies.map((m) => movieShort(m)).join(", ") : "all films";
  const ch = filters.channels.length ? filters.channels.map((c) => CHANNELS.find((x) => x.id === c)?.short ?? c).join(", ") : "all channels";
  const last = Math.min(filters.to, ds.today);
  const head: HeadProps = {
    title: s.t?.trim() || auto,
    autoTitle: auto,
    onTitle: (t) => setSp((prev) => writeEx(prev, { ...s, t }), { replace: true }),
    subtitle: `${filters.from === last ? F.dateWithDay(ds.days[last]) : F.dateRange(ds.days[filters.from], ds.days[last])} · ${scr}, ${mov}, ${ch}`,
    sources,
    preview: defs.some((x) => x.sources.includes("CV")),
    estimate: defs.some((x) => x.estimate),
  };

  const ready =
    s.mode === "rel" ? !!(s.x && s.y) : s.mode === "trend" ? s.ms.length > 0 : s.mode === "break" || s.mode === "grid" ? !!s.y : false;
  const viewKey = `${sp.toString()}`;

  let canvas;
  if (!s.mode || (!ready && !s.y && !s.x && !s.ms.length)) canvas = <StarterCards onPick={applyStarter} />;
  else if (!ready)
    canvas = (
      <CanvasCard>
        <CanvasHeader head={head} />
        <CanvasMessage
          icon={MODE_ICON[s.mode]}
          title={s.mode === "rel" ? `Choose ${s.y ? "an X" : "a Y"} metric to plot against ${metricName((s.y ?? s.x)!)}` : "Choose a metric"}
          body="Metrics that can't be measured at this grain are greyed out in the list, with the reason."
        />
      </CanvasCard>
    );
  else if (s.mode === "rel") canvas = <RelView key={viewKey.replace(/&?ex\.t=[^&]*/, "")} s={s} head={head} onOpen={onOpen} canOpen={canOpen} />;
  else if (s.mode === "trend") canvas = <TrendView s={s} head={head} grain={s.tg === "auto" ? d.grain : s.tg} />;
  else if (s.mode === "break") canvas = <BreakView s={s} head={head} onOpen={onOpen} canOpen={canOpen} />;
  else canvas = <GridView s={s} head={head} />;

  return (
    <div className={cn("grid grid-cols-[20rem_minmax(0,1fr)] items-start gap-(--adm-gap)", stale)}>
      <aside
        aria-label="Explore builder"
        className="adm-scroll sticky top-[calc(var(--adm-topbar-h)+var(--adm-filterbar-h)+1rem)] max-h-[calc(100dvh-var(--adm-topbar-h)-var(--adm-filterbar-h)-2rem)] overflow-y-auto rounded-md border border-hairline bg-surface p-5 shadow-raised"
      >
        <Builder
          state={s}
          onChange={onChange}
          trendGrain={d.grain}
          hasCompare={!!d.compare}
          logReason={{ x: s.x ? null : "Choose X first", y: s.y ? null : "Choose Y first" }}
          activeStarter={starterOf(s)}
          onStarter={(id) => applyStarter(STARTERS.find((x) => x.id === id)!)}
          onSave={() => {
            addView({ name: head.title, search: sp.toString(), mode: s.mode ?? "rel" });
            showToast({ tone: "success", title: "View saved", detail: "It stays in the builder until you close this tab." });
          }}
          onOpenSaved={(search) => setSp(new URLSearchParams(search))}
        />
      </aside>
      <div className="min-w-0 space-y-(--adm-gap)">{canvas}</div>

      <ShowDrawer showIdx={showIdx} onClose={() => setShowIdx(null)} />
      <IntervalDrawer showIdx={intervalIdx} onClose={() => setIntervalIdx(null)} />
      <ItemDrawer productId={itemId} onClose={() => setItemId(null)} />
      <SliceDrawer slice={slice} onClose={() => setSlice(null)} />
    </div>
  );
}

function StarterCards({ onPick }: { onPick: (s: Starter) => void }) {
  return (
    <CanvasCard>
      <h2 className="text-title-3 text-fg">Start with a question</h2>
      <p className="mt-0.5 max-w-2xl text-label text-fg-2">
        Each one joins app, counter, box-office or camera data. Pick one, then change any part of it on the left. Every view is a link you can share.
      </p>
      <ol className="mt-5 grid grid-cols-2 gap-3">
        {STARTERS.map((st, i) => {
          const Icon = MODE_ICON[st.state.mode];
          const ids = [st.state.y, st.state.x, st.state.sz, ...(st.state.ms ?? [])].filter((m): m is string => metricOk(m));
          const sources = [...new Set(ids.flatMap((m) => getMetric(m).sources))] as SourceId[];
          return (
            <li key={st.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onPick(st)}
                className="group flex h-full w-full flex-col items-start gap-2 rounded-sm border border-hairline bg-surface p-4 text-left transition-colors hover:border-fg-3 hover:bg-tonal"
              >
                <span className="flex w-full items-center gap-2">
                  <span className="tnum flex size-6 items-center justify-center rounded-full bg-tonal text-caption font-semibold text-fg group-hover:bg-surface">{i + 1}</span>
                  <Icon size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" />
                  <span className="ml-auto">
                    <SourceBadges sources={sources} dataOnly />
                  </span>
                </span>
                <span className="text-headline text-fg">{st.question}</span>
                <span className="text-caption text-fg-2">{st.plots}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </CanvasCard>
  );
}
