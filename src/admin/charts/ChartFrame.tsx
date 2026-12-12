/* ChartFrame: sizing, the plot well, focus and the accessible name.
   Lobby: the well is the white card itself. Auditorium: a navy-950 well (rounded-xs + hairline)
   inside the navy-900 card, so slots 3–4 always sit on the surface they were validated against. */
import { forwardRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useChartSize } from "./useChartSize";
import { useVizDefs } from "./hatch";

export interface ChartFrameProps {
  /** Total height in px, including the x-axis band. */
  height: number;
  ariaLabel: string;
  /** Draw inside the plot well (default true). Off-well marks (sparklines, meters) pass false. */
  well?: boolean;
  className?: string;
  /** Rendered above the well (legend). */
  header?: ReactNode;
  /** HTML overlay positioned over the SVG (labels, brush hints). */
  overlay?: (width: number) => ReactNode;
  children: (width: number) => ReactNode;
  focusable?: boolean;
  onKeyDown?: (e: KeyboardEvent<SVGSVGElement>) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onPointerMove?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerLeave?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerDown?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: PointerEvent<SVGSVGElement>) => void;
  cursor?: string;
}

export const ChartFrame = forwardRef<SVGSVGElement, ChartFrameProps>(function ChartFrame(
  { height, ariaLabel, well = true, className, header, overlay, children, focusable = true, cursor, ...handlers },
  svgRef,
) {
  useVizDefs();
  const { ref, width } = useChartSize();
  return (
    <div className={cn("adm-chart min-w-0", className)}>
      {header}
      <div ref={ref} className={cn("relative w-full", well && "adm-plot-well")} style={{ height }}>
        {width > 0 && (
          <svg
            ref={svgRef}
            width={width}
            height={height}
            role="img"
            aria-label={ariaLabel}
            tabIndex={focusable ? 0 : undefined}
            className="block touch-none select-none rounded-xs outline-offset-2"
            style={{ cursor }}
            onKeyDown={handlers.onKeyDown}
            onFocus={handlers.onFocus}
            onBlur={handlers.onBlur}
            onPointerMove={handlers.onPointerMove}
            onPointerLeave={handlers.onPointerLeave}
            onPointerDown={handlers.onPointerDown}
            onPointerUp={handlers.onPointerUp}
          >
            {children(width)}
          </svg>
        )}
        {width > 0 && overlay?.(width)}
      </div>
    </div>
  );
});
