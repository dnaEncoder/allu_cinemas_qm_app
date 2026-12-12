import { useRef } from "react";
import logoSrc from "@/assets/allu-movies-logo.svg";
import { cn } from "@/lib/cn";

export interface LogoProps {
  className?: string;
  /** Fired after a 700ms press (Home: opens the demo panel). */
  onLongPress?: () => void;
}

/** Allu Cinemas wordmark. Appears once, on Home. */
export function Logo({ className, onLongPress }: LogoProps) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const start = () => {
    if (!onLongPress) return;
    clear();
    timer.current = setTimeout(() => {
      onLongPress();
      timer.current = null;
    }, 700);
  };
  return (
    <img
      src={logoSrc}
      alt="Allu Cinemas"
      draggable={false}
      onPointerDown={start}
      onPointerUp={clear}
      onPointerLeave={clear}
      onContextMenu={(e) => onLongPress && e.preventDefault()}
      className={cn("h-7 w-auto select-none", className)}
    />
  );
}
