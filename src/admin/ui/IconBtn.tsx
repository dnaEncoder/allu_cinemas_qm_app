/* Desktop-dense icon-only button for the admin (32 or 36 px; icons 16 / 20). */
import { forwardRef, type ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export interface IconBtnProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: LucideIcon;
  /** Accessible name (required). */
  label: string;
  size?: "sm" | "md";
  variant?: "plain" | "tonal" | "outline";
  pressed?: boolean;
  /** Small count badge (number) or dot (true). */
  badge?: number | boolean;
}

const VARIANT = {
  plain: "text-fg-2 hover:bg-tonal hover:text-fg",
  tonal: "bg-tonal text-fg hover:bg-tonal-strong",
  outline: "border border-hairline text-fg hover:bg-tonal",
};

export const IconBtn = forwardRef<HTMLButtonElement, IconBtnProps>(function IconBtn(
  { icon: Icon, label, size = "md", variant = "plain", pressed, badge, className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-xs transition-colors duration-(--dur-instant) disabled:pointer-events-none disabled:opacity-40",
        size === "md" ? "size-9" : "size-8",
        VARIANT[variant],
        pressed && "bg-tonal-strong text-fg",
        className,
      )}
      {...rest}
    >
      <Icon size={size === "md" ? 20 : 16} strokeWidth={1.75} aria-hidden />
      {badge !== undefined && badge !== false && badge !== 0 && (
        <span
          aria-hidden
          className={cn(
            "absolute top-0.5 right-0.5 rounded-full bg-danger text-ivory-50",
            badge === true ? "size-2" : "min-w-4 px-1 text-caption leading-4 tnum",
          )}
        >
          {badge === true ? null : badge}
        </span>
      )}
    </button>
  );
});
