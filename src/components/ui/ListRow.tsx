import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Icon / image / avatar on the left. */
  leading?: ReactNode;
  /** Value, switch, price… on the right. */
  trailing?: ReactNode;
  /** Shows a chevron (defaults to true when `to` or `onClick` is set and no trailing). */
  chevron?: boolean;
  /** Navigate on tap. */
  to?: string;
  onClick?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  className?: string;
}

/** A 56px list row. Renders a Link (to), button (onClick) or plain div. Use inside <ListGroup>. */
export function ListRow({ title, subtitle, leading, trailing, chevron, to, onClick, destructive, disabled, className }: ListRowProps) {
  const interactive = !!to || !!onClick;
  const showChevron = chevron ?? (interactive && !trailing);
  const content = (
    <>
      {leading && <span className="flex shrink-0 items-center text-fg-2">{leading}</span>}
      <span className="flex min-w-0 flex-1 flex-col py-3">
        <span className={cn("text-body font-medium", destructive ? "text-danger" : "text-fg")}>{title}</span>
        {subtitle && <span className="text-caption text-fg-2">{subtitle}</span>}
      </span>
      {trailing && <span className="flex shrink-0 items-center gap-2 text-body text-fg-2">{trailing}</span>}
      {showChevron && <ChevronRight size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-3" />}
    </>
  );
  const cls = cn(
    "flex min-h-14 w-full items-center gap-3 px-4 text-left",
    interactive && "transition-colors duration-(--dur-instant) active:bg-tonal",
    disabled && "pointer-events-none opacity-50",
    className,
  );
  if (to) {
    return (
      <Link to={to} className={cls} aria-disabled={disabled || undefined}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} disabled={disabled} className={cls}>
        {content}
      </button>
    );
  }
  return <div className={cls}>{content}</div>;
}

export interface ListGroupProps {
  /** Optional overline heading above the group. */
  heading?: string;
  children: ReactNode;
  className?: string;
}

/** Grouped list: surface, hairline border, radius 16, hairline dividers between rows. */
export function ListGroup({ heading, children, className }: ListGroupProps) {
  return (
    <section className={className}>
      {heading && <h3 className="mb-2 px-1 text-overline text-fg-2">{heading}</h3>}
      <div className="divide-y divide-hairline overflow-hidden rounded-md border border-hairline bg-surface">{children}</div>
    </section>
  );
}
