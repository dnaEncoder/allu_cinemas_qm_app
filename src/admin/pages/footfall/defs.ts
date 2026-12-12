/* Registry → (i) popover definition. */
import type { MetricDefinition } from "../../ui";
import type { MetricDef } from "../../metrics/types";

export function definitionOf(def: MetricDef, note?: string): MetricDefinition {
  const notes = [def.estimate ? "Estimate" : null, def.sources.includes("CV") ? "Computer vision is a simulated preview" : null, note ?? null].filter(Boolean);
  return { name: def.name, definition: def.definition, formula: def.formula, sources: def.sources, note: notes.length ? notes.join(" · ") : undefined };
}
