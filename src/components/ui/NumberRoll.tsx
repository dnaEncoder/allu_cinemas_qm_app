import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/format";
import { quick } from "@/lib/motion";

export interface NumberRollProps {
  value: number;
  /** Formats the number for display; digits roll individually. Default: String. */
  format?: (n: number) => string;
  className?: string;
}

function Digit({ char, dir }: { char: string; dir: 1 | -1 }) {
  const reduce = useReducedMotion();
  return (
    <span className="relative inline-flex h-[1lh] overflow-hidden">
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.span
          key={char}
          custom={dir}
          initial={reduce ? { opacity: 0 } : { y: `${dir * 100}%`, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { y: `${dir * -100}%`, opacity: 0 }}
          transition={quick}
          className="inline-block"
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Animated number: each digit rolls (up when increasing). Tabular figures. */
export function NumberRoll({ value, format = String, className }: NumberRollProps) {
  const [prev, setPrev] = useState(value);
  const [dir, setDir] = useState<1 | -1>(1);
  if (value !== prev) {
    setDir(value > prev ? 1 : -1);
    setPrev(value);
  }
  const text = format(value);
  const chars = text.split("");
  return (
    <span className={cn("relative inline-flex tnum", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {chars.map((ch, i) => {
          const pos = chars.length - i; // key from the right so units stay put
          return /\d/.test(ch) ? <Digit key={`d${pos}`} char={ch} dir={dir} /> : <span key={`s${pos}`}>{ch}</span>;
        })}
      </span>
    </span>
  );
}

export interface AnimatedPriceProps {
  amount: number;
  className?: string;
}

/** ₹ amount with rolling digits. Combine with the `price` utility and a type size. */
export function AnimatedPrice({ amount, className }: AnimatedPriceProps) {
  return <NumberRoll value={Math.round(amount)} format={formatINR} className={className} />;
}
