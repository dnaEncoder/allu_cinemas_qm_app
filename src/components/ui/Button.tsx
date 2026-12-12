import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "./button-styles";
import { AnimatedPrice } from "./NumberRoll";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Replaces the label with a 3-dot pulse; width is kept. Sets aria-busy. */
  loading?: boolean;
  leadingIcon?: LucideIcon;
  trailingIcon?: LucideIcon;
  /** Split CTA: label left, rolling amount right ("Add to order ······ ₹540"). */
  amount?: number;
  /** Show a trailing chevron (default true for variant="text"). */
  chevron?: boolean;
  children?: ReactNode;
}

const ICON_SIZE: Record<ButtonSize, number> = { lg: 20, md: 20, sm: 16 };

function LoadingDots() {
  return (
    <span aria-hidden className="absolute inset-0 flex items-center justify-center gap-1.5">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 rounded-full bg-current animate-dot"
          style={{ animationDelay: `${i * 0.16}s` }}
        />
      ))}
    </span>
  );
}

/**
 * Button. Variants: primary (navy / gold in dark), accent (gold: money moments only),
 * tonal, outline, text (ink + chevron), destructive. Sizes lg 52 / md 44 / sm 36.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "primary",
    size = "lg",
    fullWidth,
    loading = false,
    leadingIcon: Leading,
    trailingIcon: Trailing,
    amount,
    chevron,
    className,
    children,
    disabled,
    type = "button",
    ...rest
  },
  ref,
) {
  const showChevron = chevron ?? variant === "text";
  const iconSize = ICON_SIZE[size];
  const split = amount !== undefined;

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      className={buttonClasses({
        variant,
        size,
        fullWidth: fullWidth || split,
        className: cn(split && "justify-between!", loading && "pointer-events-none", className),
      })}
      {...rest}
    >
      <span className={cn("contents", loading && "[&>*]:invisible")}>
        {split ? (
          <>
            <span className="inline-flex items-center gap-2">
              {Leading && <Leading size={iconSize} strokeWidth={1.75} aria-hidden />}
              {children}
            </span>
            <AnimatedPrice amount={amount} className="price" />
          </>
        ) : (
          <>
            {Leading && <Leading size={iconSize} strokeWidth={1.75} aria-hidden />}
            {children != null && <span className="inline-flex items-center">{children}</span>}
            {Trailing && <Trailing size={iconSize} strokeWidth={1.75} aria-hidden />}
            {showChevron && <ChevronRight size={iconSize - 2} strokeWidth={2} aria-hidden className="-ml-1" />}
          </>
        )}
      </span>
      {loading && <LoadingDots />}
    </button>
  );
});
