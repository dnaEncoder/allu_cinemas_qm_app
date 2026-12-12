import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SectionHeaderProps {
  title: string;
  /** Route for "See all" (renders a real link). */
  to?: string;
  actionLabel?: string;
  /** Optional caption under the title. */
  subtitle?: string;
  id?: string;
  as?: "h2" | "h3";
  className?: string;
}

/** Section heading (title-3) with an optional "See all ›" link. Heading → content gap is 12. */
export function SectionHeader({ title, to, actionLabel = "See all", subtitle, id, as: H = "h2", className }: SectionHeaderProps) {
  return (
    <div className={cn("mb-3 flex items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        <H id={id} className="text-title-3 text-fg">
          {title}
        </H>
        {subtitle && <p className="mt-0.5 text-caption text-fg-2">{subtitle}</p>}
      </div>
      {to && (
        <Link
          to={to}
          className="-mr-2 inline-flex h-11 shrink-0 items-center gap-0.5 rounded-sm px-2 text-label text-fg active:bg-tonal"
          aria-label={`${actionLabel}: ${title}`}
        >
          {actionLabel}
          <ChevronRight size={16} strokeWidth={2} aria-hidden />
        </Link>
      )}
    </div>
  );
}
