import { cn } from "@/lib/cn";

export interface VegMarkProps {
  veg: boolean;
  size?: "sm" | "md";
  className?: string;
}

/** Indian food mark: green square + dot (veg), red square + dot (non-veg). */
export function VegMark({ veg, size = "sm", className }: VegMarkProps) {
  return (
    <span
      role="img"
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      title={veg ? "Vegetarian" : "Non-vegetarian"}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-surface",
        size === "sm" ? "size-3.5" : "size-4.5",
        veg ? "border-success" : "border-danger",
        className,
      )}
    >
      <span className={cn("rounded-full", size === "sm" ? "size-1.5" : "size-2", veg ? "bg-success" : "bg-danger")} />
    </span>
  );
}
