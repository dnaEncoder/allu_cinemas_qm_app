import { forwardRef, type ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: LucideIcon;
  /** Accessible name (required, icon-only control). */
  label: string;
  variant?: "plain" | "tonal" | "chrome" | "on-hero";
  size?: "md" | "sm";
  /** Badge: number shows a count, true shows a dot. */
  badge?: number | boolean;
  /** For toggles (e.g. favourite). */
  pressed?: boolean;
  iconClassName?: string;
  /** Fill the icon (used for active favourite). */
  filled?: boolean;
}

const VARIANTS = {
  plain: "text-fg active:bg-tonal",
  tonal: "bg-tonal text-on-tonal active:bg-tonal-strong",
  chrome: "glass text-fg shadow-float",
  "on-hero": "bg-on-hero/10 text-on-hero active:bg-on-hero/20",
};

/** 44×44 round icon button (36 visual for sm, still a 44 target). */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant = "plain", size = "md", badge, pressed, className, iconClassName, filled, type = "button", ...rest },
  ref,
) {
  const count = typeof badge === "number" ? badge : 0;
  return (
    <button
      ref={ref}
      type={type}
      aria-label={count > 0 ? `${label}, ${count} new` : label}
      aria-pressed={pressed}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full transition-[transform,background-color] duration-(--dur-instant) ease-snap active:scale-[0.94]",
        size === "md" ? "size-11" : "size-9 before:absolute before:-inset-1 before:content-['']",
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      <Icon
        size={size === "md" ? 22 : 18}
        strokeWidth={1.75}
        aria-hidden
        className={iconClassName}
        fill={filled ? "currentColor" : "none"}
      />
      {badge !== undefined && badge !== false && (count > 0 || badge === true) && (
        <span
          aria-hidden
          className={cn(
            "absolute flex items-center justify-center rounded-full bg-accent text-on-accent ring-2 ring-bg",
            count > 0 ? "right-0.5 top-0.5 h-4.5 min-w-4.5 px-1 text-overline tnum normal-case tracking-normal" : "right-2 top-2 size-2.5",
          )}
        >
          {count > 0 ? (count > 9 ? "9+" : count) : null}
        </span>
      )}
    </button>
  );
});
