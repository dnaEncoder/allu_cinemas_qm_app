import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { formatCountdown } from "@/lib/format";
import { useNow } from "@/store/hooks";

export interface CountdownProps {
  /** Target app-time ms (e.g. order.readyAt, timeline.intervalStart). */
  to: number;
  /** Text for screen readers, e.g. "until the interval". */
  label?: string;
  className?: string;
  /** Called once when it reaches 0. */
  onDone?: () => void;
}

/** Live mm:ss countdown (tabular). role="timer"; does not announce every tick. */
export function Countdown({ to, label = "remaining", className, onDone }: CountdownProps) {
  const now = useNow();
  const ms = Math.max(0, to - now);
  const done = ms === 0;
  const fired = useRef(false);

  useEffect(() => {
    if (done && !fired.current) {
      fired.current = true;
      onDone?.();
    }
    if (!done) fired.current = false;
  }, [done, onDone]);

  const mins = Math.floor(ms / 60_000);
  const secs = Math.floor((ms % 60_000) / 1000);
  return (
    <span role="timer" aria-label={`${mins} min ${secs} s ${label}`} className={cn("tnum", className)}>
      {formatCountdown(ms)}
    </span>
  );
}
