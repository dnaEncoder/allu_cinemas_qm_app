import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "accent" | "tonal" | "outline" | "text" | "destructive";
export type ButtonSize = "lg" | "md" | "sm";

const BASE =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap outline-offset-2 " +
  "transition-[transform,background-color,color,border-color,opacity] duration-(--dur-instant) ease-snap " +
  "active:scale-[0.97] disabled:pointer-events-none aria-disabled:pointer-events-none";

const SIZES: Record<ButtonSize, string> = {
  lg: "h-13 rounded-md px-6 text-headline",
  md: "h-11 rounded-sm px-5 text-label",
  sm: "h-9 rounded-full px-4 text-label",
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary active:bg-primary-pressed disabled:bg-disabled disabled:text-on-disabled",
  accent: "bg-accent text-on-accent active:bg-accent-pressed disabled:bg-disabled disabled:text-on-disabled",
  tonal: "bg-tonal text-on-tonal active:bg-tonal-strong disabled:text-on-disabled",
  outline: "border-[1.5px] border-hairline bg-transparent text-fg active:bg-tonal disabled:text-on-disabled",
  text: "bg-transparent text-fg active:bg-tonal disabled:text-on-disabled",
  destructive: "bg-danger-soft text-danger active:opacity-80 disabled:bg-disabled disabled:text-on-disabled",
};

/** Text buttons sit tighter so their label aligns with surrounding content. */
const TEXT_SIZES: Record<ButtonSize, string> = {
  lg: "h-13 rounded-sm px-3 -mx-3 text-headline",
  md: "h-11 rounded-sm px-3 -mx-3 text-label",
  sm: "h-9 rounded-full px-3 -mx-3 text-label",
};

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

/** Button classes, for styling a <Link> or <a> exactly like <Button>. */
export function buttonClasses({ variant = "primary", size = "lg", fullWidth, className }: ButtonStyleOptions = {}): string {
  return cn(BASE, variant === "text" ? TEXT_SIZES[size] : SIZES[size], VARIANTS[variant], fullWidth && "w-full", className);
}
