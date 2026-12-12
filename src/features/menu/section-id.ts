/** DOM id of a menu section (scroll-spy target). */
export const sectionDomId = (id: string) => `menu-section-${id}`;

/** Bottom edge of a sticky element once stuck, relative to its scroll container's top. */
export function stuckBottom(el: HTMLElement | null): number {
  if (!el) return 0;
  return parseFloat(getComputedStyle(el).top) + el.offsetHeight;
}

/**
 * The studio photos sit on a bright cream backdrop. In the Auditorium theme we take
 * them down a touch so a grid of them doesn't glare in a dark hall.
 */
export const DIM_PHOTOS_IN_DARK = "[[data-theme=auditorium]_&_img]:brightness-90 [[data-theme=auditorium]_&_img]:saturate-110";
