/* FilterBar (plan §2.3): one row, sticky under the TopBar. Date range · compare │ Screen · Movie ·
   Channel │ chips for non-default filters · Reset · Export · Copy link. Each route picks a mode. */
import { useMemo } from "react";
import { Download, Link2, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { CHANNELS, SCREENS, screenName } from "../data/entities";
import { computeMetrics, useAdminData } from "../metrics/hooks";
import { scalarMetrics } from "../metrics/registry";
import { COMPARE_OPTIONS, DEFAULT_PARAMS, RANGE_PRESETS, isDefaultFilters, movieOptions, useGlobalParams } from "../state/filters";
import { showToast } from "../state/toast";
import { IconBtn, MultiSelect, Select, Tooltip, downloadCsv } from "../ui";
import type { ChannelId } from "../data/types";
import type { CompareMode } from "../metrics/types";
import { DateRangePicker } from "./DateRangePicker";
import type { FilterMode } from "./nav";

export function FilterBar({ mode }: { mode: FilterMode }) {
  const data = useAdminData();
  const { ds } = data;
  const [p, update] = useGlobalParams();
  const movies = useMemo(() => movieOptions(ds.days), [ds.days]);
  if (mode === "hidden") return null;

  const showCompare = mode === "full" || mode === "no-channel" || mode === "date-compare";
  const showDims = mode === "full" || mode === "no-channel";
  const showChannel = mode === "full";
  const isDefault = isDefaultFilters(p);
  const impliedScreens = p.m.length && !p.s.length ? movies.filter((m) => p.m.includes(m.id) && m.screen != null).map((m) => m.screen!) : [];

  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (p.r !== DEFAULT_PARAMS.r && mode !== "day") chips.push({ key: "r", label: RANGE_PRESETS.find((x) => x.id === p.r)?.label ?? data.range.label, clear: () => update({ r: DEFAULT_PARAMS.r }) });
  if (showCompare && p.c !== DEFAULT_PARAMS.c) chips.push({ key: "c", label: COMPARE_OPTIONS.find((x) => x.id === p.c)!.label, clear: () => update({ c: DEFAULT_PARAMS.c }) });
  if (showDims) {
    for (const s of p.s) chips.push({ key: `s${s}`, label: screenName(s), clear: () => update({ s: p.s.filter((x) => x !== s) }) });
    for (const m of p.m) chips.push({ key: `m${m}`, label: movies.find((x) => x.id === m)?.label ?? String(m), clear: () => update({ m: p.m.filter((x) => x !== m) }) });
    if (showChannel) for (const c of p.ch) chips.push({ key: `ch${c}`, label: CHANNELS.find((x) => x.id === c)?.label ?? c, clear: () => update({ ch: p.ch.filter((x) => x !== c) }) });
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast({ tone: "success", title: "Link copied", detail: "Anyone with the link sees this exact view." });
    } catch {
      showToast({ tone: "error", title: "Couldn't copy the link", detail: "Copy it from the address bar instead." });
    }
  };

  const exportCsv = () => {
    const defs = scalarMetrics().filter((d) => d.grains.includes("total"));
    const vals = computeMetrics(data, defs.map((d) => d.id), { noSpark: true });
    const rows = [["Metric", "Value", "Display", "Compare", "Change", "Sources"], ...vals.map((v) => [v.def.name, v.value ?? "", v.display, v.compare ?? "", v.delta?.text ?? "", v.def.sources.join(" + ")])];
    downloadCsv(`cineflow-${data.range.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`, rows);
  };

  return (
    <div className="sticky top-(--adm-topbar-h) z-10 flex h-(--adm-filterbar-h) items-center gap-2 border-b border-hairline bg-bg/95 px-6 backdrop-blur-sm" role="toolbar" aria-label="Filters">
      <DateRangePicker value={p.r} onChange={(r) => update({ r })} days={ds.days} today={ds.today} singleDay={mode === "day"} />
      {showCompare && (
        <>
          <Select<CompareMode> label="vs" value={p.c} onChange={(c) => update({ c })} options={COMPARE_OPTIONS.map((o) => ({ value: o.id, label: o.label }))} active={p.c !== DEFAULT_PARAMS.c} />
          {data.compareLabel && <span className="hidden min-w-0 truncate text-caption text-fg-2 tnum 2xl:inline">{data.compareLabel}</span>}
        </>
      )}
      {showDims && (
        <>
          <span className="mx-1 h-6 w-px shrink-0 bg-hairline" aria-hidden />
          <MultiSelect
            label="Screen"
            allLabel="All screens"
            value={p.s.map(String)}
            onChange={(v) => update({ s: v.map(Number).sort() })}
            options={SCREENS.map((s) => ({ value: String(s.id), label: s.name }))}
            summarize={(sel) => (sel.length === 1 ? sel[0].label : `${sel.length} screens`)}
          />
          <MultiSelect
            label="Movie"
            allLabel="All movies"
            value={p.m.map((m) => m ?? "earlier")}
            onChange={(v) => update({ m: v.map((x) => (x === "earlier" ? null : x)) })}
            options={movies.map((m) => ({ value: m.id ?? "earlier", label: m.label, detail: m.screen ? screenName(m.screen) : "Shown before this window" }))}
            summarize={(sel) => (sel.length === 1 ? sel[0].label : `${sel.length} movies`)}
          />
          {showChannel && (
            <MultiSelect<ChannelId>
              label="Channel"
              allLabel="All channels"
              value={p.ch}
              onChange={(v) => update({ ch: v })}
              options={CHANNELS.map((c) => ({ value: c.id, label: c.label }))}
              summarize={(sel) => (sel.length === 1 ? sel[0].label : `${sel.length} channels`)}
            />
          )}
        </>
      )}
      {(chips.length > 0 || impliedScreens.length > 0) && <span className="mx-1 h-6 w-px shrink-0 bg-hairline" aria-hidden />}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
        {chips.map((c) => (
          <span key={c.key} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-tonal pr-1 pl-2.5 text-caption font-semibold text-fg">
            {c.label}
            <button type="button" onClick={c.clear} className="inline-flex size-5 items-center justify-center rounded-full text-fg-2 hover:bg-tonal-strong hover:text-fg" aria-label={`Remove ${c.label}`}>
              <X size={12} strokeWidth={2} />
            </button>
          </span>
        ))}
        {impliedScreens.length > 0 && (
          <Tooltip content="Each film plays on one screen in this window, so the movie filter implies its screen.">
            <span tabIndex={0} className="inline-flex h-7 shrink-0 items-center rounded-full border border-dashed border-fg-3 px-2.5 text-caption text-fg-2">
              {impliedScreens.map(screenName).join(", ")} (implied)
            </span>
          </Tooltip>
        )}
        {!isDefault && (
          <button type="button" onClick={() => update({ r: DEFAULT_PARAMS.r, c: DEFAULT_PARAMS.c, s: [], m: [], ch: [] })} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-caption font-semibold text-fg-2 hover:bg-tonal hover:text-fg">
            <RotateCcw size={12} strokeWidth={2} aria-hidden />
            Reset
          </button>
        )}
      </div>
      <div className={cn("flex shrink-0 items-center gap-1")}>
        <IconBtn icon={Download} label="Export this view's metrics (CSV)" onClick={exportCsv} />
        <IconBtn icon={Link2} label="Copy link to this view" onClick={copyLink} />
      </div>
    </div>
  );
}
