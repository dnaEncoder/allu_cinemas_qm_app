import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { buttonClasses } from "./button-styles";

export interface EmptyStateProps {
  icon?: LucideIcon;
  /** Fraunces headline. */
  title: string;
  /** One line of body. */
  body: string;
  /** One button: navigate (to) or act (onClick). */
  action?: { label: string; to?: string; onClick?: () => void };
  className?: string;
}

/** Empty state: icon in a tinted well, Fraunces headline, one line, one button. */
export function EmptyState({ icon: Icon, title, body, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center px-8 py-12 text-center", className)}>
      {Icon && (
        <span className="mb-5 flex size-18 items-center justify-center rounded-full image-well-fallback text-mark">
          <Icon size={32} strokeWidth={1.5} aria-hidden />
        </span>
      )}
      <h2 className="text-title-2 text-fg">{title}</h2>
      <p className="mt-2 max-w-72 text-body text-fg-2">{body}</p>
      {action &&
        (action.to ? (
          <Link to={action.to} className={buttonClasses({ variant: "primary", size: "md", className: "mt-6" })}>
            {action.label}
          </Link>
        ) : (
          <Button variant="primary" size="md" className="mt-6" onClick={action.onClick}>
            {action.label}
          </Button>
        ))}
    </div>
  );
}
