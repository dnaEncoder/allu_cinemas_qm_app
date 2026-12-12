/* SVG ↔ client coordinate helpers shared by every chart. */
/** Convert an SVG-local point to client coordinates for the tooltip. */
export function toClient(svg: SVGSVGElement | null, x: number, y: number): { x: number; y: number } {
  if (!svg) return { x, y };
  const r = svg.getBoundingClientRect();
  return { x: r.left + x, y: r.top + y };
}
/** Pointer position relative to the SVG. */
export function localPoint(svg: SVGSVGElement | null, e: { clientX: number; clientY: number }): { x: number; y: number } {
  if (!svg) return { x: 0, y: 0 };
  const r = svg.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
