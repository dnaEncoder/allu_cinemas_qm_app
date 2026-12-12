import { cn } from "@/lib/cn";

export type BtnVariant = "primary" | "outline" | "tonal" | "text" | "danger" | "danger-soft";

export function btnClasses({ variant = "outline", size = "md", className }: { variant?: BtnVariant; size?: "sm" | "md"; className?: string } = {}): string {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full text-label whitespace-nowrap transition-colors duration-(--dur-instant) disabled:cursor-not-allowed",
    size === "md" ? "h-9 px-4" : "h-8 px-3",
    variant === "primary" && "bg-primary text-on-primary hover:bg-primary-pressed disabled:bg-disabled disabled:text-on-disabled",
    variant === "outline" && "border border-hairline bg-surface text-fg hover:bg-tonal disabled:text-on-disabled disabled:hover:bg-surface",
    variant === "tonal" && "bg-tonal text-fg hover:bg-tonal-strong disabled:text-on-disabled",
    variant === "text" && "px-2.5 text-fg hover:bg-tonal disabled:text-on-disabled",
    variant === "danger" && "bg-danger text-surface hover:opacity-90 disabled:bg-disabled disabled:text-on-disabled",
    variant === "danger-soft" && "bg-danger-soft text-danger hover:opacity-90",
    className,
  );
}
