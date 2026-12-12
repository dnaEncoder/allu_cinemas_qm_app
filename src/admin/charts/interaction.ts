/* Shared keyboard handling for charts with discrete marks (bars, cells, stages). */
import type { KeyboardEvent } from "react";

/** ←/→ (and ↑/↓) move the active index; Home/End jump; Esc clears; Enter/Space selects. Returns true if handled. */
export function handleIndexKeys(
  e: KeyboardEvent,
  count: number,
  active: number | null,
  set: (i: number | null) => void,
  onSelect?: (i: number) => void,
): boolean {
  if (count === 0) return false;
  const i = active ?? -1;
  let next: number;
  switch (e.key) {
    case "ArrowRight":
    case "ArrowDown":
      next = Math.min(count - 1, i + 1);
      break;
    case "ArrowLeft":
    case "ArrowUp":
      next = i < 0 ? count - 1 : Math.max(0, i - 1);
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = count - 1;
      break;
    case "Escape":
      set(null);
      return true;
    case "Enter":
    case " ":
      if (active != null && onSelect) {
        e.preventDefault();
        onSelect(active);
        return true;
      }
      return false;
    default:
      return false;
  }
  e.preventDefault();
  set(next);
  return true;
}

/** Signed relative delta text for tooltips: "▲ 6.2%". */
export function relDeltaText(cur: number | null | undefined, prev: number | null | undefined): string | null {
  if (cur == null || prev == null || !prev) return null;
  const d = (cur - prev) / Math.abs(prev);
  if (!Number.isFinite(d)) return null;
  if (Math.abs(d) < 0.005) return "No change";
  return `${d > 0 ? "▲" : "▼"} ${Math.abs(d * 100).toFixed(1)}%`;
}
