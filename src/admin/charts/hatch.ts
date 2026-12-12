/* Hatch patterns mounted once per page (a hidden <svg> in <body>), referenced by url(#id) from every chart.
   Tone-on-tone: thin strokes in the plot surface colour over the mark's own fill. */
import { useLayoutEffect } from "react";

export const HATCH_45 = "adm-hatch-45";
export const HATCH_135 = "adm-hatch-135";
export const HATCH_NULL = "adm-hatch-null";

const DEFS_ID = "adm-viz-defs";

function ensureDefs() {
  if (typeof document === "undefined" || document.getElementById(DEFS_ID)) return;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("id", DEFS_ID);
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";
  svg.style.width = "0";
  svg.style.height = "0";
  svg.style.overflow = "hidden";
  svg.innerHTML = `
    <defs>
      <pattern id="${HATCH_45}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" style="stroke: var(--viz-surface); stroke-width: 2; stroke-opacity: 0.55" />
      </pattern>
      <pattern id="${HATCH_135}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(135)">
        <line x1="0" y1="0" x2="0" y2="6" style="stroke: var(--viz-surface); stroke-width: 2; stroke-opacity: 0.55" />
      </pattern>
      <pattern id="${HATCH_NULL}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" style="fill: var(--surface-muted)" />
        <line x1="0" y1="0" x2="0" y2="6" style="stroke: var(--hairline); stroke-width: 2" />
      </pattern>
    </defs>`;
  document.body.appendChild(svg);
}

/** Call from any chart; mounts the shared defs once. */
export function useVizDefs() {
  useLayoutEffect(() => ensureDefs(), []);
}

/** Hatch overlay id for a slot when "Patterns on charts" is on (slots 3–4 only). */
export function patternFor(slot: number | string | undefined, patternsOn: boolean): string | null {
  if (!patternsOn) return null;
  if (slot === 3) return HATCH_45;
  if (slot === 4) return HATCH_135;
  return null;
}
