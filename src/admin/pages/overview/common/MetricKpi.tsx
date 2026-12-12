/* Stream A shared: a KPI tile bound to a registry metric. Value, delta, sparkline, sources and the
   definition popover all come from the registry through useMetrics, so a tile on Overview and the
   same tile on its owning page always print the same number for the same filters. */
import type { ReactNode } from "react";
import { KpiTile, type KpiBullet } from "../../../ui";
import { useAdminData, useMetrics, type MetricOptions } from "../../../metrics/hooks";
import type { MetricValue } from "../../../metrics/types";

export interface MetricKpiProps {
  id: string;
  label?: string;
  to?: string;
  onClick?: () => void;
  /** Replace the sparkline with a target bullet. */
  bullet?: (m: MetricValue) => KpiBullet | undefined;
  /** Second figure beside the value (p90 next to p50). */
  secondaryId?: string;
  secondaryLabel?: string;
  status?: (m: MetricValue) => ReactNode;
  opts?: MetricOptions;
  live?: boolean;
  period?: string;
}

export function MetricKpi({ id, label, to, onClick, bullet, secondaryId, secondaryLabel, status, opts, live, period }: MetricKpiProps) {
  const { compareLabel } = useAdminData();
  const ids = secondaryId ? [id, secondaryId] : [id];
  const [m, sec] = useMetrics(ids, opts);
  const def = m.def;
  return (
    <KpiTile
      label={label ?? def.name}
      value={m.display}
      delta={m.delta}
      period={period ?? compareLabel ?? undefined}
      spark={m.spark}
      bullet={bullet?.(m)}
      secondary={sec && sec.value != null ? { label: secondaryLabel ?? sec.def.short ?? sec.def.name, value: sec.display } : undefined}
      status={status?.(m)}
      sources={def.sources.filter((s) => s !== "RCP" && s !== "CFG")}
      definition={{ name: def.name, definition: def.definition, formula: def.formula, sources: def.sources }}
      na={m.na}
      estimate={def.estimate}
      to={to}
      onClick={onClick}
      live={live}
    />
  );
}
