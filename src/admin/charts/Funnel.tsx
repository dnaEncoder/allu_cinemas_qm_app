/* Funnel (§7): horizontal bars on a shared left baseline, widths to scale, ordinal ramp light → dark.
   Stage label and count on the left; between stages a chip "64% continue · 36% drop"; source badge per stage;
   optional side branch drawn as an offset bar. Hover: count, % of previous, % of first, delta vs compare. */
import { useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { useVizDefs } from "./hatch";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { SourceTag } from "./SourceTag";
import { ordinalColors } from "./palette";
import { handleIndexKeys, relDeltaText } from "./interaction";
import { count as fmtCount, pct } from "../metrics/format";
import type { SourceId } from "../data/types";

export interface FunnelStage {
  key: string;
  label: string;
  value: number;
  compare?: number | null;
  source: SourceId[];
  note?: string;
}

export interface FunnelProps {
  stages: FunnelStage[];
  orientation?: "h";
  onSelect?: (key: string) => void;
  /** Side branch after a stage, e.g. "Skipped the queue: app pickup". */
  branch?: { afterKey: string; label: string; value: number };
  valueFormat?: (v: number) => string;
  /** Show abandonment counts between stages in danger with an icon (Footfall). */
  dropEmphasis?: boolean;
  compareLabel?: string;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function Funnel({ stages, onSelect, branch, valueFormat = fmtCount, dropEmphasis, compareLabel = "Compare", tableView, ariaLabel, className }: FunnelProps) {
  useVizDefs();
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const colors = ordinalColors(stages.length);
  const first = stages[0]?.value || 1;
  const max = Math.max(1, ...stages.map((s) => s.value));

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "label", header: "Stage" },
          { key: "value", header: "Count", align: "right" },
          { key: "prev", header: "% of previous", align: "right" },
          { key: "first", header: "% of first", align: "right" },
          ...(stages.some((s) => s.compare != null) ? [{ key: "compare", header: compareLabel, align: "right" as const }] : []),
        ]}
        rows={[
          ...stages.map((s, i) => ({
            label: s.label,
            value: valueFormat(s.value),
            prev: i === 0 ? "–" : stages[i - 1].value ? pct(s.value / stages[i - 1].value, 0) : "–",
            first: pct(s.value / first, 0),
            compare: s.compare == null ? "–" : valueFormat(s.compare),
          })),
          ...(branch ? [{ label: branch.label, value: valueFormat(branch.value), prev: "–", first: pct(branch.value / first, 0), compare: "–" }] : []),
        ]}
      />
    );
  }

  const tip = active != null ? stages[active] : null;
  return (
    <div
      ref={ref}
      tabIndex={0}
      role="img"
      aria-label={ariaLabel ?? `Funnel: ${stages.map((s) => `${s.label} ${valueFormat(s.value)}`).join(", ")}`}
      className={cn("adm-plot-well px-3 py-3 outline-offset-2", className)}
      onKeyDown={(e) =>
        handleIndexKeys(e, stages.length, active, (i) => {
          setActive(i);
          const el = i == null ? null : ref.current?.querySelector<HTMLElement>(`[data-stage="${i}"]`);
          if (el) {
            const r = el.getBoundingClientRect();
            setAnchor({ x: r.left + r.width / 2, y: r.top });
          } else setAnchor(null);
        }, onSelect ? (i) => onSelect(stages[i].key) : undefined)
      }
      onBlur={() => {
        setActive(null);
        setAnchor(null);
      }}
      onPointerLeave={() => {
        setActive(null);
        setAnchor(null);
      }}
    >
      <ol className="space-y-0">
        {stages.map((s, i) => {
          const w = (s.value / max) * 100;
          const prev = i > 0 ? stages[i - 1].value : null;
          const cont = prev ? s.value / prev : null;
          const drop = prev != null ? prev - s.value : 0;
          return (
            <li key={s.key}>
              {cont != null && (
                <div className="flex items-center gap-2 py-1 pl-[34%]">
                  <span className="inline-flex h-5 items-center rounded-full bg-tonal px-2 text-caption tnum text-fg-2">
                    {pct(cont, 0)} continue · {pct(1 - cont, 0)} drop
                  </span>
                  {dropEmphasis && drop > 0 && (
                    <span className="inline-flex items-center gap-1 text-caption tnum text-danger">
                      <ArrowDown size={16} strokeWidth={1.75} aria-hidden />
                      {valueFormat(drop)} left
                    </span>
                  )}
                </div>
              )}
              <div
                data-stage={i}
                className={cn("grid grid-cols-[34%_1fr] items-center gap-3 rounded-xs py-1", onSelect && "cursor-pointer")}
                onPointerMove={(e) => {
                  setActive(i);
                  setAnchor({ x: e.clientX, y: e.clientY });
                }}
                onClick={onSelect ? () => onSelect(s.key) : undefined}
              >
                <div className="min-w-0">
                  <p className={cn("truncate text-label", active === i ? "text-fg" : "text-fg")}>{s.label}</p>
                  <p className="flex flex-wrap items-center gap-1.5 text-caption tnum text-fg-2">
                    {valueFormat(s.value)}
                    {s.source.map((src) => (
                      <SourceTag key={src} source={src} />
                    ))}
                  </p>
                </div>
                <div className="relative h-6">
                  <div
                    className="adm-anim h-6 rounded-r-[4px] transition-[width] duration-(--dur-quick)"
                    style={{ width: `${Math.max(0.5, w)}%`, background: colors[i], filter: active === i ? "brightness(1.08)" : undefined }}
                  />
                  {s.compare != null && <div className="absolute top-[-2px] h-7 w-0.5 rounded-full bg-viz-ghost" style={{ left: `calc(${(s.compare / max) * 100}% - 1px)` }} />}
                </div>
              </div>
              {branch && branch.afterKey === s.key && (
                <div className="grid grid-cols-[34%_1fr] items-center gap-3 py-1">
                  <p className="min-w-0 pl-4 text-caption text-pretty text-fg-2">↳ {branch.label}</p>
                  <div className="flex items-center gap-2">
                    <div className="h-3.5 rounded-r-[4px]" style={{ width: `${Math.max(0.5, (branch.value / max) * 100)}%`, background: colors[Math.min(colors.length - 1, i + 1)], opacity: 0.55 }} />
                    <span className="text-caption tnum text-fg-2">{valueFormat(branch.value)}</span>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <ChartTooltip anchor={tip ? anchor : null}>
        {tip && active != null && (
          <>
            <TipTitle>{tip.label}</TipTitle>
            <TipRow color={colors[active]} swatch="rect" value={valueFormat(tip.value)} />
            {active > 0 && stages[active - 1].value > 0 && <TipRow swatch="none" value={pct(tip.value / stages[active - 1].value, 0)} label="of previous stage" muted />}
            <TipRow swatch="none" value={pct(tip.value / first, 0)} label="of first stage" muted />
            {tip.compare != null && (
              <TipNote>
                {compareLabel}: <span className="tnum text-fg">{valueFormat(tip.compare)}</span>
                {relDeltaText(tip.value, tip.compare) && <> · {relDeltaText(tip.value, tip.compare)}</>}
              </TipNote>
            )}
            {tip.note && <TipNote>{tip.note}</TipNote>}
          </>
        )}
      </ChartTooltip>
    </div>
  );
}
