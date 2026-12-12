/* Scale legend for sequential and diverging fills: stepped bar with min, (mid) and max. */
import { cn } from "@/lib/cn";

export function ScaleLegend({
  colors,
  min,
  max,
  mid,
  label,
  className,
}: {
  colors: string[];
  min: string;
  max: string;
  mid?: string;
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", className)}
      aria-label={`${label ? label + ": " : ""}scale from ${min} to ${max}`}
      role="img"
    >
      {label && (
        <span className="text-caption whitespace-nowrap text-fg-2">
          {label}
        </span>
      )}
      {/* min, ramp, max and mid stay together on one line; only the label may wrap above them */}
      <span className="inline-flex items-center gap-2 whitespace-nowrap">
        <span className="text-caption tnum text-fg-2">{min}</span>
        <span className="relative flex h-2 w-32 overflow-hidden rounded-full">
          {colors.map((c, i) => (
            <span key={i} className="h-full flex-1" style={{ background: c }} />
          ))}
        </span>
        <span className="text-caption tnum text-fg-2">{max}</span>
        {mid && <span className="text-caption text-fg-3">· mid {mid}</span>}
      </span>
    </div>
  );
}
