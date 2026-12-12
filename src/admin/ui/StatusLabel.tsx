/* Severity / status: icon + word, never colour alone. Warning-family hues are only used on
   icons and dots; the word stays in ink on light surfaces. */
import { cn } from "@/lib/cn";
import { SEVERITY_META, type Severity } from "./meta";

export interface StatusLabelProps {
  severity: Severity;
  /** Overrides the default word ("Low", "Over target", "Out"). */
  children?: React.ReactNode;
  /** chip = tinted capsule; inline = icon + word on the surface. */
  variant?: "inline" | "chip";
  size?: "sm" | "md";
  className?: string;
}

export function StatusLabel({ severity, children, variant = "inline", size = "md", className }: StatusLabelProps) {
  const m = SEVERITY_META[severity];
  const Icon = m.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-semibold whitespace-nowrap",
        size === "sm" ? "text-caption" : "text-label",
        variant === "chip" && cn("h-6 rounded-full px-2", m.soft),
        m.word,
        className,
      )}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden className={cn("shrink-0", m.iconCls)} />
      {children ?? m.label}
    </span>
  );
}
