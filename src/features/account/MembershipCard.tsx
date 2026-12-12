/* The membership card: the Rewards screen's one navy slab.
   1.586:1 like a real card, gold foil hairline, tilt + sheen on drag/scroll,
   tap flips it in 3D to the member QR. Reduced motion → no tilt, no sheen
   travel, and the flip becomes a cross-fade. */
import { useState, type PointerEvent, type ReactNode } from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { QrCode as QrIcon, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatPoints } from "@/lib/format";
import { emphasis, standard } from "@/lib/motion";
import { NumberRoll } from "@/components/ui/NumberRoll";
import { QrCode } from "@/components/ui/QrCode";
import { useScrollContainer } from "@/components/ui/scroll-context";
import { memberQrValue } from "./account-utils";

export interface MembershipCardProps {
  tierName: string;
  points: number;
  memberId: string;
  holder: string | null;
  isGuest: boolean;
}

export function MembershipCard({ tierName, points, memberId, holder, isGuest }: MembershipCardProps) {
  const reduce = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const scroller = useScrollContainer();

  // Tilt (pointer) and sheen position (pointer + scroll), springed for weight.
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const sheen = useMotionValue(0.25);
  const sTiltX = useSpring(tiltX, { stiffness: 220, damping: 22 });
  const sTiltY = useSpring(tiltY, { stiffness: 220, damping: 22 });
  const sSheen = useSpring(sheen, { stiffness: 120, damping: 20 });
  const sheenX = useTransform(sSheen, [0, 1], ["-80%", "180%"]);
  const sheenOpacity = useTransform(sSheen, [0, 0.5, 1], [0.35, 0.9, 0.35]);
  const glare = useMotionTemplate`radial-gradient(120% 80% at ${useTransform(sSheen, [0, 1], [10, 90])}% 0%, var(--color-on-hero) 0%, transparent 60%)`;

  const { scrollY } = useScroll({ container: scroller ?? undefined });
  useMotionValueEvent(scrollY, "change", (y) => {
    if (reduce) return;
    sheen.set(0.25 + Math.min(1, Math.max(0, y / 360)) * 0.6);
  });

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (reduce || e.pointerType === "touch") return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    tiltY.set((px - 0.5) * 12);
    tiltX.set(-(py - 0.5) * 9);
    sheen.set(px);
  }
  function onPointerLeave() {
    tiltX.set(0);
    tiltY.set(0);
  }

  const label = flipped ? "Member QR. Tap to show the card front." : `${tierName} membership card. Tap to show your member QR.`;

  const front = (
    <CardFace>
      <div className="flex items-start justify-between">
        <p className="text-overline text-on-hero-2">Allu Cinemas</p>
        <span className="flex items-center gap-1 text-caption text-on-hero-2">
          <QrIcon size={16} strokeWidth={1.75} aria-hidden />
          Tap for QR
        </span>
      </div>
      <p className="mt-1 text-title-1 text-hero-accent">{isGuest ? "Guest" : tierName}</p>
      <div className="mt-auto flex items-end justify-between gap-3">
        <div>
          <p className="text-display text-on-hero">
            <NumberRoll value={points} format={formatPoints} />
          </p>
          <p className="text-label text-on-hero-2">points to spend</p>
        </div>
        <div className="min-w-0 text-right">
          <p className="truncate text-label text-on-hero uppercase tracking-wide">{holder ?? "Guest"}</p>
          <p className="tnum text-caption text-on-hero-2">{memberId}</p>
        </div>
      </div>
    </CardFace>
  );

  const back = (
    <CardFace>
      <div className="flex h-full items-center gap-4">
        <QrCode value={memberQrValue(memberId)} size={112} label={`Member QR for ${memberId}`} />
        <div className="min-w-0 flex-1">
          <p className="text-overline text-on-hero-2">Member QR</p>
          <p className="mt-1 text-headline text-on-hero">Scan at any counter</p>
          <p className="mt-1 text-caption text-on-hero-2">Earn points on cash and box-office orders too.</p>
          <p className="mt-3 tnum text-label text-hero-accent">{memberId}</p>
        </div>
      </div>
      <span className="absolute bottom-4 right-5 flex items-center gap-1 text-caption text-on-hero-2">
        <RotateCcw size={16} strokeWidth={1.75} aria-hidden /> Flip
      </span>
    </CardFace>
  );

  return (
    <div className="perspective-[1200px]" onPointerMove={onPointerMove} onPointerLeave={onPointerLeave}>
      <motion.div style={reduce ? undefined : { rotateX: sTiltX, rotateY: sTiltY }} className="transform-3d">
        <motion.button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={label}
          aria-pressed={flipped}
          whileTap={{ scale: 0.985 }}
          animate={reduce ? undefined : { rotateY: flipped ? 180 : 0 }}
          transition={emphasis}
          className="relative block aspect-[1.586] w-full rounded-lg text-left shadow-raised transform-3d"
        >
          {reduce ? (
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={flipped ? "back" : "front"}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={standard}
                className="absolute inset-0"
              >
                {flipped ? back : front}
              </motion.div>
            </AnimatePresence>
          ) : (
            <>
              <div className="absolute inset-0 backface-hidden" aria-hidden={flipped}>
                {front}
                {/* foil sheen */}
                <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
                  <motion.div
                    style={{ x: sheenX, opacity: sheenOpacity }}
                    className="absolute inset-y-[-20%] left-0 w-1/2 -skew-x-12 bg-linear-to-r from-transparent via-hero-accent/18 to-transparent"
                  />
                  <motion.div style={{ backgroundImage: glare }} className="absolute inset-0 opacity-[0.07]" />
                </div>
              </div>
              <div className="absolute inset-0 rotate-y-180 backface-hidden" aria-hidden={!flipped}>
                {back}
              </div>
            </>
          )}
        </motion.button>
      </motion.div>
    </div>
  );
}

function CardFace({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "absolute inset-0 flex flex-col overflow-hidden rounded-lg border border-hero-hairline bg-hero p-5 text-on-hero",
        className,
      )}
    >
      {/* fine foil inner rule */}
      <span aria-hidden className="pointer-events-none absolute inset-1.5 rounded-[18px] border border-hero-accent/12" />
      <div className="relative flex h-full flex-col">{children}</div>
    </div>
  );
}
