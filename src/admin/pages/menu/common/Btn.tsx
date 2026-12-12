/* Stream C buttons (Manage pages). Same look as the kit's inline buttons: 36px pills, label type.
   primary = navy (ink in Lobby, gold in Auditorium via tokens); outline / tonal / text / danger. */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { btnClasses, type BtnVariant } from "./btnClasses";

export interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  size?: "sm" | "md";
  icon?: LucideIcon;
  trailingIcon?: LucideIcon;
  children?: ReactNode;
}

export const Btn = forwardRef<HTMLButtonElement, BtnProps>(function Btn({ variant = "outline", size = "md", icon: Icon, trailingIcon: Trailing, className, children, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={btnClasses({ variant, size, className })} {...rest}>
      {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden className="-ml-0.5 shrink-0" />}
      {children}
      {Trailing && <Trailing size={16} strokeWidth={1.75} aria-hidden className="-mr-1 shrink-0" />}
    </button>
  );
});
