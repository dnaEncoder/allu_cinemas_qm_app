/* Legend above the plot for ≥ 2 series. Rect swatch for bars and areas, short stroke for lines.
   Click isolates a series; clicking it again restores all. Text in fg-2. */
import { cn } from "@/lib/cn";
import { HATCH_135, HATCH_45 } from "./hatch";

export interface LegendItem {
  key: string;
  label: string;
  color: string;
  kind?: "rect" | "line" | "dot" | "ring" | "ghost";
  /** Hatch overlay ("Patterns on charts" or projection). */
  hatch?: string | null;
}

export function Legend({
  items,
  isolated,
  onToggle,
  className,
}: {
  items: LegendItem[];
  isolated?: string | null;
  onToggle?: (key: string) => void;
  className?: string;
}) {
  if (items.length < 2) return null;
  return (
    <ul className={cn("mb-2 flex flex-wrap items-center gap-x-4 gap-y-1", className)} aria-label="Legend">
      {items.map((it) => {
        const dim = isolated != null && isolated !== it.key;
        const content = (
          <>
            <Swatch item={it} />
            <span className="text-caption text-fg-2">{it.label}</span>
          </>
        );
        return (
          <li key={it.key}>
            {onToggle ? (
              <button
                type="button"
                aria-pressed={isolated === it.key}
                title={isolated === it.key ? "Show all series" : `Show only ${it.label}`}
                onClick={() => onToggle(it.key)}
                className={cn("flex min-h-6 items-center gap-1.5 rounded-xs px-0.5 transition-opacity duration-(--dur-quick)", dim && "opacity-40")}
              >
                {content}
              </button>
            ) : (
              <span className="flex min-h-6 items-center gap-1.5">{content}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Swatch({ item }: { item: LegendItem }) {
  if (item.kind === "line" || item.kind === "ghost")
    return <span aria-hidden className="h-0.5 w-3.5 rounded-full" style={{ background: item.color, opacity: item.kind === "ghost" ? 0.9 : 1 }} />;
  if (item.kind === "ring") return <span aria-hidden className="size-2.5 rounded-full border-2" style={{ borderColor: item.color }} />;
  if (item.kind === "dot") return <span aria-hidden className="size-2.5 rounded-full" style={{ background: item.color }} />;
  return (
    <svg aria-hidden width={10} height={10} className="shrink-0">
      <rect width={10} height={10} rx={2.5} style={{ fill: item.color }} />
      {item.hatch && <rect width={10} height={10} rx={2.5} fill={`url(#${item.hatch === HATCH_135 ? HATCH_135 : HATCH_45})`} />}
    </svg>
  );
}
