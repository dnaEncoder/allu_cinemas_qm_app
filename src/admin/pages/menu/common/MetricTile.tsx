/* KpiTile fed straight from a registry MetricValue (value, delta vs the compare period, sparkline,
   sources and the dictionary definition), so Manage tiles match every other page. */
import { useFilters } from "../../../metrics/hooks";
import type { MetricValue } from "../../../metrics/types";
import { KpiTile, type KpiTileProps } from "../../../ui";

export function MetricTile({ m, label, ...rest }: { m: MetricValue; label?: string } & Partial<Omit<KpiTileProps, "value" | "delta" | "label">>) {
  const { compareLabel } = useFilters();
  return (
    <KpiTile
      label={label ?? m.def.name}
      value={m.display}
      delta={m.delta}
      period={m.delta && compareLabel ? compareLabel : undefined}
      spark={m.spark}
      na={m.na}
      sources={m.def.sources}
      estimate={m.def.estimate}
      definition={{ name: m.def.name, definition: m.def.definition, formula: m.def.formula, sources: m.def.sources, note: m.def.estimate ? "Estimate" : undefined }}
      {...rest}
    />
  );
}
