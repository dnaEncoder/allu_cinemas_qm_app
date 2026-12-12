import type { ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { standard } from "@/lib/motion";

export interface ProgressRingProps {
  /** 0..1 */
  value: number;
  size?: number;
  stroke?: number;
  /** Ring colour role. */
  tone?: "accent" | "primary" | "on-hero" | "on-accent";
  children?: ReactNode;
  className?: string;
  label?: string;
}

const TRACK = {
  accent: "text-tonal-strong",
  primary: "text-tonal-strong",
  "on-hero": "text-on-hero/15",
  "on-accent": "text-on-accent/15",
};
const BAR = {
  accent: "text-mark",
  primary: "text-primary",
  "on-hero": "text-hero-accent",
  "on-accent": "text-on-accent",
};

/** Circular progress (ETA ring, QR validity, tier progress). Content goes in the centre. */
export function ProgressRing({ value, size = 64, stroke = 4, tone = "accent", children, className, label }: ProgressRingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className={TRACK[tone]} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={standard}
          className={BAR[tone]}
        />
      </svg>
      <div className="relative flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
