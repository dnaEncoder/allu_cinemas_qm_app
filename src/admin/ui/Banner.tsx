/* Page-level banner: info / preview (CV, simulated data) / warning / danger / soon / success.
   Icon + text; text always ink (warning hue only on the icon). */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CircleAlert, CircleCheck, Eye, Hourglass, Info, OctagonAlert, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Badge } from "./Badge";

export type BannerTone = "info" | "preview" | "warning" | "danger" | "soon" | "success";

const TONE: Record<BannerTone, { box: string; icon: LucideIcon; iconCls: string }> = {
  info: { box: "bg-info-soft", icon: Info, iconCls: "text-info" },
  preview: { box: "bg-accent-soft border border-dashed border-mark/50", icon: Eye, iconCls: "text-mark" },
  warning: { box: "bg-warning-soft", icon: CircleAlert, iconCls: "text-warning" },
  danger: { box: "bg-danger-soft", icon: OctagonAlert, iconCls: "text-danger" },
  soon: { box: "bg-surface-muted border border-hairline", icon: Hourglass, iconCls: "text-mark" },
  success: { box: "bg-success-soft", icon: CircleCheck, iconCls: "text-success" },
};

export interface BannerProps {
  tone?: BannerTone;
  /** Bold lead-in ("Preview", "Coming soon"). */
  title?: ReactNode;
  children: ReactNode;
  action?: { label: string; onClick?: () => void; to?: string };
  onDismiss?: () => void;
  icon?: LucideIcon;
  className?: string;
}

export function Banner({ tone = "info", title, children, action, onDismiss, icon, className }: BannerProps) {
  const t = TONE[tone];
  const Icon = icon ?? t.icon;
  const actionCls =
    "ml-auto inline-flex h-8 shrink-0 items-center rounded-full px-3 text-label text-fg underline-offset-2 hover:bg-tonal hover:underline";
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-sm px-4 py-3", t.box, className)}>
      <Icon size={20} strokeWidth={1.75} aria-hidden className={cn("mt-px shrink-0", t.iconCls)} />
      <p className="min-w-0 flex-1 text-label font-medium text-fg">
        {tone === "soon" && (
          <Badge tone="accent" className="mr-2 align-[1px]">
            Soon
          </Badge>
        )}
        {title && <span className="mr-1 font-semibold">{title}</span>}
        <span className="font-normal text-fg">{children}</span>
      </p>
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
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-fg-2 hover:bg-tonal">
          <X size={16} strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}
