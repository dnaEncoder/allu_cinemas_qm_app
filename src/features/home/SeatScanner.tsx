import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import type { SeatSession } from "@/types";
import { cn } from "@/lib/cn";
import { buzz } from "@/lib/chime";
import { celebrate, standard } from "@/lib/motion";
import { QrCode } from "@/components/ui/QrCode";
import { seatQrValue } from "./session-actions";

export interface SeatScannerProps {
  /** The seat whose QR is "in view" (what the scanner will detect). */
  target: SeatSession;
  onDetected: (booking: SeatSession) => void;
  /** How long the simulated camera takes to lock on. */
  delayMs?: number;
  className?: string;
}

const CORNERS = [
  "left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-md",
  "right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-md",
  "left-0 bottom-0 border-l-[3px] border-b-[3px] rounded-bl-md",
  "right-0 bottom-0 border-r-[3px] border-b-[3px] rounded-br-md",
];

/**
 * Simulated camera viewfinder. A seat back with its QR plate drifts gently in frame,
 * a gold scan line sweeps, and after `delayMs` the brackets lock onto the code.
 * Always dark (it is a camera), so it uses the static navy palette in both themes.
 */
export function SeatScanner({ target, onDetected, delayMs = 1500, className }: SeatScannerProps) {
  const [found, setFound] = useState(false);
  const done = useRef(onDetected);
  const latest = useRef(target);
  useEffect(() => {
    done.current = onDetected;
    latest.current = target;
  });
  const targetKey = `${target.bookingId}|${target.row}${target.seat}`;

  useEffect(() => {
    const lock = setTimeout(() => {
      setFound(true);
      buzz(40);
    }, delayMs);
    const finish = setTimeout(() => done.current(latest.current), delayMs + 700);
    return () => {
      clearTimeout(lock);
      clearTimeout(finish);
    };
  }, [delayMs, targetKey]);

  const seat = `${target.row}${target.seat}`;

  return (
    <div className={cn("flex flex-col items-center", className)}>
      <div
        className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-navy-950"
        role="img"
        aria-label={found ? `Camera view: seat QR for ${seat} detected` : "Camera view: looking for the QR on your seat"}
      >
        {/* The "camera feed": a seat back in low light, drifting with the hand */}
        <motion.div
          aria-hidden
          className="absolute inset-0"
          animate={found ? { x: 0, y: 0, rotate: 0, scale: 1.04 } : { x: [0, 6, -4, 3, 0], y: [0, -5, 4, -2, 0], rotate: [0, 0.6, -0.4, 0.3, 0] }}
          transition={found ? standard : { duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
          <div className="absolute inset-x-[14%] top-[10%] bottom-[-12%] rounded-t-[40%] bg-navy-800" />
          <div className="absolute inset-x-[20%] top-[16%] bottom-[-12%] rounded-t-[38%] bg-navy-900" />
          <div className="absolute left-[8%] right-[8%] bottom-[6%] h-[3%] rounded-full bg-navy-800" />
          {/* seat-back plate */}
          <div className="absolute left-1/2 top-[30%] w-[46%] -translate-x-1/2 rounded-md bg-navy-800 p-2.5 pb-2">
            <QrCode value={seatQrValue(target)} size={96} className="w-full justify-center blur-[0.4px]" label="Seat QR code" />
            <p className="mt-1.5 text-center text-overline text-gold-300">
              {target.screen} · Seat {seat}
            </p>
          </div>
        </motion.div>

        {/* low-light vignette */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,var(--color-navy-950)_95%)]"
        />

        {/* scan frame */}
        <motion.div
          aria-hidden
          className="absolute left-1/2 top-[27%] aspect-square w-[58%] -translate-x-1/2"
          animate={found ? { scale: 0.92 } : { scale: [1, 1.03, 1] }}
          transition={found ? celebrate : { duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        >
          {CORNERS.map((c) => (
            <span
              key={c}
              className={cn(
                "absolute size-8 transition-colors duration-(--dur-quick)",
                found ? "border-gold-300" : "border-ivory-50/85",
                c,
              )}
            />
          ))}
          {!found && (
            <motion.span
              className="absolute inset-x-2 h-0.5 rounded-full bg-gold-300 shadow-[0_0_16px_2px_var(--color-gold-500)]"
              initial={{ top: "8%" }}
              animate={{ top: ["8%", "92%", "8%"] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
        </motion.div>

        <AnimatePresence>
          {found && (
            <motion.div
              aria-hidden
              className="absolute inset-0 flex items-center justify-center bg-navy-950/45"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={standard}
            >
              <motion.span
                className="flex size-16 items-center justify-center rounded-full bg-gold-500 text-navy-950"
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={celebrate}
              >
                <Check size={32} strokeWidth={2.5} />
              </motion.span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* live camera chip */}
        <span className="absolute left-3 top-3 inline-flex h-6 items-center gap-1.5 rounded-full bg-navy-950/60 px-2.5 text-caption font-semibold text-ivory-50">
          <span aria-hidden className="relative flex size-1.5">
            <span className="absolute inset-0 rounded-full bg-danger-500 animate-pulse-ring" />
            <span className="relative size-1.5 rounded-full bg-danger-500" />
          </span>
          Camera
        </span>
      </div>
      <p aria-live="polite" className="mt-4 min-h-6 text-center text-body text-fg-2">
        {found ? (
          <span className="text-fg">
            Found it · <span className="font-semibold">{target.screen}, seat {seat}</span>
          </span>
        ) : (
          "Point your camera at the QR on your seat"
        )}
      </p>
    </div>
  );
}
