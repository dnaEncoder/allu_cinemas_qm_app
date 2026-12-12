/* Explore builder rail (plan §4.6): mode, metric pickers with grain rules enforced, options,
   starter questions and saved views. Every control writes the URL through `onChange`. */
import { useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ArrowUpDown, BarChart3, Bookmark, Grid3x3, LineChart, Plus, ScatterChart, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Checkbox, Combobox, IconBtn, InfoPopover, Select, SourceBadges, type ComboGroup } from "../../ui";
import { getMetric } from "../../metrics/registry";
import type { Grain, TimeGrain } from "../../metrics/types";
import { definitionOf } from "../footfall/defs";
import {
  AB_OPTIONS,
  BREAK_DIMS,
  COLOR_OPTIONS,
  GRID_DIMS,
  POINT_GRAINS,
  STARTERS,
  TIME_GRAINS,
  abReason,
  colorReason,
  grainEffect,
  grainLabel,
  groupedMetrics,
  metricReason,
  unitWord,
} from "./catalog";
import { useSavedViews } from "./saved";
import type { AbMode, ColorBy, ExMode, ExOpt, ExState } from "./url";

export interface BuilderProps {
  state: ExState;
  onChange: (patch: Partial<ExState>) => void;
  /** Resolved trend grain when tg = auto (follows the global range). */
  trendGrain: TimeGrain;
  hasCompare: boolean;
  /** Reasons the log options are unavailable (values at or below zero). */
  logReason: { x: string | null; y: string | null };
  activeStarter: string | null;
  onStarter: (id: string) => void;
  onSave: () => void;
  onOpenSaved: (search: string) => void;
}

/** Full-width select trigger with the chevron at the right edge, matching the metric pickers. */
const FULL = "w-full [&>span:last-of-type]:flex-1 [&>span:last-of-type]:text-left";

const MODES: { value: ExMode; label: string; icon: LucideIcon; hint: string }[] = [
  { value: "rel", label: "Relationship", icon: ScatterChart, hint: "Two metrics, one dot each" },
  { value: "trend", label: "Trend", icon: LineChart, hint: "Up to 3 metrics over time" },
  { value: "break", label: "Breakdown", icon: BarChart3, hint: "One metric, ranked" },
  { value: "grid", label: "Grid", icon: Grid3x3, hint: "One metric, two dimensions" },
];

export function Builder(p: BuilderProps) {
  const { state: s, onChange } = p;
  const mode: ExMode = s.mode ?? "rel";
  const views = useSavedViews((v) => v.views);
  const removeView = useSavedViews((v) => v.remove);
  const trendG: Grain = s.tg === "auto" ? p.trendGrain : s.tg;

  return (
    <div className="space-y-5">
      <Section title="Mode">
        <ModePicker value={s.mode} onChange={(m) => onChange({ mode: m })} />
      </Section>

      <Divider />

      {mode === "rel" && (
        <Section title="Variables">
          <MetricField label="Y" hint="vertical axis" value={s.y} need={[s.by]} avoid={s.x} onChange={(v) => onChange({ mode: "rel", y: v })} />
          <div className="-my-1 flex justify-center">
            <button
              type="button"
              onClick={() => onChange({ mode: "rel", x: s.y, y: s.x })}
              disabled={!s.x && !s.y}
              className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium text-fg-2 transition-colors hover:bg-tonal hover:text-fg disabled:opacity-50"
            >
              <ArrowUpDown size={16} strokeWidth={1.75} aria-hidden />
              Swap X and Y
            </button>
          </div>
          <MetricField label="X" hint="horizontal axis" value={s.x} need={[s.by]} avoid={s.y} onChange={(v) => onChange({ mode: "rel", x: v })} />
          <Field label="Each point is">
            <Select<Grain>
              label="Each point is"
              showLabel={false}
              value={s.by}
              onChange={(v) => onChange({ mode: "rel", by: v })}
              className={FULL}
              options={POINT_GRAINS.map((g) => ({ value: g, label: grainLabel(g), detail: g === s.by ? undefined : grainEffect(s, { by: g }, p.trendGrain) ?? undefined }))}
            />
          </Field>
          <Field label="Colour by" note="Four colours at most, the rest grey">
            <Select<ColorBy>
              label="Colour by"
              showLabel={false}
              value={s.c}
              onChange={(v) => onChange({ mode: "rel", c: v })}
              className={FULL}
              options={COLOR_OPTIONS.map((o) => {
                const r = colorReason(o.value, s.by);
                return { value: o.value, label: o.label, disabled: !!r, reason: r ?? undefined };
              })}
            />
          </Field>
          <MetricField label="Size by" value={s.sz} need={[s.by]} onChange={(v) => onChange({ mode: "rel", sz: v })} noneLabel="Same size" />
        </Section>
      )}

      {mode === "trend" && (
        <Section title="Metrics" note="Up to 3, stacked on one time axis">
          {[0, 1, 2].slice(0, Math.min(3, s.ms.length + 1)).map((i) => {
            const id = s.ms[i] ?? null;
            const others = s.ms.filter((_, j) => j !== i);
            return (
              <MetricField
                key={i}
                label={`Metric ${i + 1}`}
                value={id}
                need={[trendG]}
                avoid={others}
                onChange={(v) => {
                  const ms = [...s.ms];
                  if (v == null) ms.splice(i, 1);
                  else ms[i] = v;
                  onChange({ mode: "trend", ms: ms.filter(Boolean) });
                }}
                removable={id != null && s.ms.length > 1}
                placeholder={i === 0 ? "Choose a metric" : "Add a metric"}
                leading={i > 0 && !id ? <Plus size={16} strokeWidth={1.75} aria-hidden className="text-fg-2" /> : undefined}
              />
            );
          })}
          <Field label="Time step">
            <Select<TimeGrain | "auto">
              label="Time step"
              showLabel={false}
              value={s.tg}
              onChange={(v) => onChange({ mode: "trend", tg: v })}
              className={FULL}
              options={[
                { value: "auto", label: `Auto (${grainLabel(p.trendGrain).toLowerCase()})`, detail: "Follows the date range" },
                ...TIME_GRAINS.map((g) => ({ value: g, label: grainLabel(g), detail: g === s.tg ? undefined : grainEffect(s, { tg: g }, p.trendGrain) ?? undefined })),
              ]}
            />
          </Field>
        </Section>
      )}

      {mode === "break" && (
        <Section title="Variables">
          <MetricField label="Metric" value={s.y} need={[s.by]} onChange={(v) => onChange({ mode: "break", y: v })} />
          <Field label="Split by">
            <Select<Grain>
              label="Split by"
              showLabel={false}
              value={s.by}
              onChange={(v) => onChange({ mode: "break", by: v, ab: abReason(s.ab, s.y, v, p.hasCompare) ? "none" : s.ab })}
              className={FULL}
              options={BREAK_DIMS.map((g) => ({ value: g, label: grainLabel(g), detail: g === s.by ? undefined : grainEffect(s, { by: g }, p.trendGrain) ?? undefined }))}
            />
          </Field>
          <Field label="Compare segments">
            <Select<AbMode>
              label="Compare segments"
              showLabel={false}
              value={s.ab}
              onChange={(v) => onChange({ mode: "break", ab: v })}
              className={FULL}
              options={AB_OPTIONS.map((o) => {
                const r = abReason(o.value, s.y, s.by, p.hasCompare);
                return { value: o.value, label: o.label, detail: o.detail, disabled: !!r, reason: r ?? undefined };
              })}
            />
          </Field>
        </Section>
      )}

      {mode === "grid" && (
        <Section title="Variables">
          <MetricField label="Metric" value={s.y} need={s.by === s.by2 ? [s.by] : [s.by, s.by2]} onChange={(v) => onChange({ mode: "grid", y: v })} />
          <Field label="Rows">
            <Select<Grain>
              label="Rows"
              showLabel={false}
              value={s.by}
              onChange={(v) => onChange({ mode: "grid", by: v })}
              className={FULL}
              options={GRID_DIMS.map((g) => ({
                value: g,
                label: grainLabel(g),
                disabled: g === s.by2,
                reason: g === s.by2 ? "Already the columns" : undefined,
                detail: g === s.by || g === s.by2 ? undefined : grainEffect(s, { by: g }, p.trendGrain) ?? undefined,
              }))}
            />
          </Field>
          <Field label="Columns">
            <Select<Grain>
              label="Columns"
              showLabel={false}
              value={s.by2}
              onChange={(v) => onChange({ mode: "grid", by2: v })}
              className={FULL}
              options={GRID_DIMS.map((g) => ({
                value: g,
                label: grainLabel(g),
                disabled: g === s.by,
                reason: g === s.by ? "Already the rows" : undefined,
                detail: g === s.by || g === s.by2 ? undefined : grainEffect(s, { by2: g }, p.trendGrain) ?? undefined,
              }))}
            />
          </Field>
          <button
            type="button"
            onClick={() => onChange({ mode: "grid", by: s.by2, by2: s.by })}
            className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium text-fg-2 transition-colors hover:bg-tonal hover:text-fg"
          >
            <ArrowUpDown size={16} strokeWidth={1.75} aria-hidden />
            Swap rows and columns
          </button>
        </Section>
      )}

      {(mode === "rel" || mode === "trend") && (
        <>
          <Divider />
          <Section title="Options">
            {mode === "rel" ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                <Opt s={s} opt="trend" label="Trend line" onChange={onChange} />
                <Opt s={s} opt="medians" label="Medians" onChange={onChange} />
                <Opt s={s} opt="logx" label="Log x" onChange={onChange} reason={p.logReason.x} />
                <Opt s={s} opt="logy" label="Log y" onChange={onChange} reason={p.logReason.y} />
                <Opt s={s} opt="labels" label="Label outliers" onChange={onChange} className="col-span-2" detail="The 5 points furthest from the trend" />
              </div>
            ) : (
              <Opt s={s} opt="index" label="Index to 100" onChange={onChange} detail="Merge onto one axis; each line starts at 100" reason={s.ms.length < 2 ? "Needs 2 or more metrics" : null} />
            )}
          </Section>
        </>
      )}

      <Divider />

      <Section title="Starter questions">
        <ol className="-mx-2 space-y-0.5">
          {STARTERS.map((st, i) => {
            const on = p.activeStarter === st.id;
            return (
              <li key={st.id}>
                <button
                  type="button"
                  onClick={() => p.onStarter(st.id)}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-xs px-2 py-1.5 text-left transition-colors",
                    on ? "bg-tonal text-fg" : "text-fg hover:bg-tonal",
                  )}
                >
                  <span className={cn("tnum mt-px w-4 shrink-0 text-caption font-semibold", on ? "text-fg" : "text-fg-3")}>{i + 1}</span>
                  <span className={cn("min-w-0 text-label", on && "font-semibold")}>{st.question}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </Section>

      <Divider />

      <Section
        title="Saved views"
        action={
          <button
            type="button"
            onClick={p.onSave}
            disabled={!s.mode}
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary px-3 text-caption font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Bookmark size={16} strokeWidth={1.75} aria-hidden />
            Save view
          </button>
        }
      >
        {views.length ? (
          <ul className="-mx-2 space-y-0.5">
            {views.map((v) => (
              <li key={v.id} className="group flex items-center gap-1 rounded-xs pr-1 hover:bg-tonal">
                <button type="button" onClick={() => p.onOpenSaved(v.search)} className="min-w-0 flex-1 truncate px-2 py-1.5 text-left text-label text-fg">
                  {v.name}
                </button>
                <IconBtn icon={X} label={`Remove ${v.name}`} size="sm" onClick={() => removeView(v.id)} className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-caption text-fg-2">Views you save stay here until you close the tab. Copy the link to keep one for longer.</p>
        )}
      </Section>
    </div>
  );
}

/* ---------------- pieces ---------------- */

function Section({ title, note, action, children }: { title: string; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <div>
          <h2 className="text-overline text-fg-2">{title}</h2>
          {note && <p className="text-caption text-fg-2">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Divider() {
  return <hr className="border-hairline" />;
}

function Field({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-label text-fg">
        {label}
        {note && <span className="ml-1.5 text-caption text-fg-2">{note}</span>}
      </p>
      {children}
    </div>
  );
}

function ModePicker({ value, onChange }: { value: ExMode | null; onChange: (m: ExMode) => void }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const cur = value ?? "rel";
  const onKey = (e: KeyboardEvent) => {
    const i = MODES.findIndex((m) => m.value === cur);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? 2 : e.key === "ArrowUp" ? -2 : 0;
    if (!step) return;
    e.preventDefault();
    const n = MODES[(i + step + MODES.length) % MODES.length];
    onChange(n.value);
    refs.current[n.value]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Mode" onKeyDown={onKey} className="grid grid-cols-2 gap-1.5">
      {MODES.map((m) => {
        const on = cur === m.value;
        const Icon = m.icon;
        return (
          <button
            key={m.value}
            ref={(el) => {
              refs.current[m.value] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={m.value === cur ? 0 : -1}
            onClick={() => onChange(m.value)}
            className={cn(
              "flex min-w-0 flex-col items-start gap-1 rounded-sm border px-2.5 py-2 text-left transition-colors duration-(--dur-quick)",
              on ? "border-primary bg-primary text-on-primary" : "border-hairline bg-surface text-fg hover:bg-tonal",
            )}
          >
            <Icon size={20} strokeWidth={1.75} aria-hidden className={on ? undefined : "text-fg-2"} />
            <span className="text-label font-semibold">{m.label}</span>
            <span className={cn("text-caption", on ? "opacity-80" : "text-fg-2")}>{m.hint}</span>
          </button>
        );
      })}
    </div>
  );
}

function Opt({ s, opt, label, onChange, reason, detail, className }: { s: ExState; opt: ExOpt; label: string; onChange: (p: Partial<ExState>) => void; reason?: string | null; detail?: string; className?: string }) {
  const on = s.opts.includes(opt);
  return (
    <div className={className} title={reason ?? undefined}>
      <Checkbox
        checked={on && !reason}
        disabled={!!reason}
        label={label}
        detail={reason ?? detail}
        onChange={(v) => onChange({ opts: v ? [...s.opts, opt] : s.opts.filter((o) => o !== opt) })}
      />
    </div>
  );
}

/** Searchable metric picker grouped by dictionary section; incompatible metrics disabled with the reason. */
function MetricField({
  label,
  hint,
  value,
  need,
  avoid,
  onChange,
  noneLabel,
  removable,
  placeholder = "Choose a metric",
  leading,
}: {
  label: string;
  hint?: string;
  value: string | null;
  need: Grain[];
  avoid?: string | null | string[];
  onChange: (v: string | null) => void;
  noneLabel?: string;
  removable?: boolean;
  placeholder?: string;
  leading?: ReactNode;
}) {
  const avoidList = Array.isArray(avoid) ? avoid : avoid ? [avoid] : [];
  const needKey = need.join(",");
  const avoidKey = avoidList.join(",");
  const groups: ComboGroup[] = useMemo(() => {
    const g: ComboGroup[] = groupedMetrics().map(({ group, defs }) => ({
      label: group,
      options: defs.map((d) => {
        const r = metricReason(d.id, need) ?? (avoidList.includes(d.id) ? "Already on the other axis" : null);
        return {
          value: d.id,
          label: d.name,
          secondary: unitWord(d.unit),
          keywords: `${d.id} ${d.short ?? ""} ${d.definition}`,
          trailing: <SourceBadges sources={d.sources} dataOnly />,
          disabled: !!r,
          reason: r ?? undefined,
        };
      }),
    }));
    if (noneLabel) g.unshift({ label: "Off", options: [{ value: "__none", label: noneLabel }] });
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needKey, avoidKey, noneLabel]);
  const def = value ? getMetric(value) : null;
  return (
    <div>
      <p className="mb-1.5 flex items-baseline gap-1.5 text-label text-fg">
        <span className="font-semibold">{label}</span>
        {hint && <span className="text-caption text-fg-2">{hint}</span>}
      </p>
      <div className="flex items-center gap-1">
        {leading}
        <Combobox
          label={label}
          showLabel={false}
          value={value ?? (noneLabel ? "__none" : null)}
          onChange={(v) => onChange(v === "__none" ? null : v)}
          groups={groups}
          placeholder={placeholder}
          searchPlaceholder="Search metrics"
          className="min-w-0 flex-1"
          width="24rem"
        />
        {def ? <InfoPopover def={definitionOf(def)} size="md" /> : <span className="size-6 shrink-0" aria-hidden />}
        {removable && <IconBtn icon={X} label={`Remove ${def?.name ?? "metric"}`} size="sm" onClick={() => onChange(null)} />}
      </div>
      {def && (
        <p className="mt-1 flex items-center gap-1.5 text-caption text-fg-2">
          <SourceBadges sources={def.sources} dataOnly />
          {def.estimate && <span>Estimate</span>}
        </p>
      )}
    </div>
  );
}
