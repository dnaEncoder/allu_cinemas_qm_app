/* In-content header for detail pages (a discount, a recipe): back link or breadcrumb,
   title (Inter title-3; the serif page title lives in the TopBar), meta line, actions. */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface PageHeaderProps {
  title: ReactNode;
  back?: { to: string; label: string };
  breadcrumb?: { label: string; to?: string }[];
  /** Meta line under the title (status chip, dates, badges). */
  meta?: ReactNode;
  actions?: ReactNode;
  /** Leading visual (code chip, product image). */
  leading?: ReactNode;
  className?: string;
}

export function PageHeader({ title, back, breadcrumb, meta, actions, leading, className }: PageHeaderProps) {
  return (
    <header className={cn("mb-(--adm-gap)", className)}>
      {back && (
        <Link to={back.to} className="mb-2 -ml-1.5 inline-flex h-7 items-center gap-0.5 rounded-full pr-2.5 pl-1 text-label text-fg-2 hover:bg-tonal hover:text-fg">
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
          {back.label}
        </Link>
      )}
      {breadcrumb && breadcrumb.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2">
          <ol className="flex flex-wrap items-center gap-1 text-label text-fg-2">
            {breadcrumb.map((b, i) => (
              <li key={i} className="inline-flex items-center gap-1">
                {i > 0 && <ChevronRight size={16} strokeWidth={1.75} aria-hidden className="text-fg-3" />}
                {b.to ? (
                  <Link to={b.to} className="hover:text-fg hover:underline">
                    {b.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-fg">
                    {b.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex items-start gap-4">
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0 flex-1">
          <h2 className="text-title-3 text-fg">{title}</h2>
          {meta && <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-label font-medium text-fg-2">{meta}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
