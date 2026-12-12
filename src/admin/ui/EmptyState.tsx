/* Admin empty state: icon in a tinted well, headline, one line, one action.
   page size: Fraunces headline (the brand moment: "All clear.", "Nothing here yet.").
   panel size: calmer Inter headline that sits inside a card without competing with it. */
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  body?: string;
  action?: { label: string; onClick?: () => void; to?: string };
  size?: "page" | "panel";
  className?: string;
}

export function EmptyState({ icon: Icon, title, body, action, size = "page", className }: EmptyStateProps) {
  const page = size === "page";
  const actionCls = page
    ? "mt-5 inline-flex h-9 items-center rounded-full bg-primary px-4 text-label text-on-primary transition-colors hover:bg-primary-pressed"
    : "mt-3 inline-flex h-8 items-center rounded-full px-3 text-label text-fg underline-offset-2 hover:bg-tonal hover:underline";
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", page ? "px-8 py-16" : "px-6 py-8", className)}>
      {Icon && (
        <span className={cn("flex items-center justify-center rounded-full bg-accent-soft text-mark", page ? "mb-5 size-16" : "mb-3 size-11")}>
          <Icon size={page ? 24 : 20} strokeWidth={1.75} aria-hidden />
        </span>
      )}
      <p className={cn("text-fg", page ? "text-title-2" : "text-headline")}>{title}</p>
      {body && <p className={cn("mt-1.5 max-w-md text-fg-2", page ? "text-body" : "text-label font-medium")}>{body}</p>}
      {action &&
        (action.to ? (
          <Link to={action.to} className={actionCls}>
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onClick} className={actionCls}>
            {action.label}
          </button>
        ))}
    </div>
  );
}
