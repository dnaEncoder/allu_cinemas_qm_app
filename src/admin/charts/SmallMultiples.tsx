/* SmallMultiples (§7): a layout wrapper. Panel titles in text-label; one shared axis description;
   y ticks only on the first column; with syncCrosshair one hover position drives every panel's crosshair
   (pass shared.hoverT / shared.setHoverT into LineChart's hoverT / onHoverT). */
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { niceTicks } from "./scales";

export interface SharedPanel {
  /** Shared y domain when sharedY (pass to LineChart yDomain). */
  yDomain?: [number, number];
  hoverT: number | null;
  setHoverT: ((t: number | null) => void) | undefined;
  index: number;
  /** First column: show y labels. */
  firstColumn: boolean;
  /** Last row: show x labels. */
  lastRow: boolean;
}

export interface SmallMultiplePanel {
  key: string;
  title: string;
  /** Data extent, used to compute the shared y domain. */
  extent?: [number, number];
  /** Optional figure in the panel header (e.g. the panel's total). */
  figure?: ReactNode;
  render: (size: { height: number }, shared: SharedPanel) => ReactNode;
}

export interface SmallMultiplesProps {
  panels: SmallMultiplePanel[];
  columns: number;
  sharedY?: boolean;
  syncCrosshair?: boolean;
  /** Height of each panel's chart (px). */
  panelHeight: number;
  /** Fixed shared y domain (otherwise from panel extents). */
  yDomain?: [number, number];
  /** One shared axis description under the grid (e.g. "Net sales per day, same scale"). */
  caption?: string;
  className?: string;
}

export function SmallMultiples({ panels, columns, sharedY, syncCrosshair, panelHeight, yDomain, caption, className }: SmallMultiplesProps) {
  const [hoverT, setHoverT] = useState<number | null>(null);
  const domain = useMemo<[number, number] | undefined>(() => {
    if (yDomain) return yDomain;
    if (!sharedY) return undefined;
    const ex = panels.map((p) => p.extent).filter((e): e is [number, number] => !!e);
    if (!ex.length) return undefined;
    const lo = Math.min(0, ...ex.map((e) => e[0]));
    const hi = Math.max(...ex.map((e) => e[1]));
    const t = niceTicks(lo, hi, 3);
    return [t.min, t.max];
  }, [panels, sharedY, yDomain]);
  const rows = Math.ceil(panels.length / columns);

  return (
    <div className={cn("min-w-0", className)}>
      <div className="grid gap-x-4 gap-y-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {panels.map((p, i) => (
          <div key={p.key} className="min-w-0">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <p className="truncate text-label text-fg-2">{p.title}</p>
              {p.figure && <span className="text-label tnum text-fg">{p.figure}</span>}
            </div>
            {p.render(
              { height: panelHeight },
              {
                yDomain: domain,
                hoverT: syncCrosshair ? hoverT : null,
                setHoverT: syncCrosshair ? setHoverT : undefined,
                index: i,
                firstColumn: i % columns === 0,
                lastRow: Math.floor(i / columns) === rows - 1,
              },
            )}
          </div>
        ))}
      </div>
      {caption && <p className="mt-2 text-caption text-fg-3">{caption}</p>}
    </div>
  );
}
