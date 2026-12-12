/* Motion tokens (§4.5) for motion/react. Mirror the CSS vars in index.css. */
import type { Transition } from "motion/react";

export const EASE_SNAP = [0.2, 0, 0, 1] as const;
export const EASE_STANDARD = [0.2, 0.8, 0.2, 1] as const;

export const DURATION = {
  instant: 0.1,
  quick: 0.18,
  standard: 0.28,
  emphasis: 0.42,
  celebrate: 0.8,
} as const;

/** Press states, toggles. */
export const instant: Transition = { duration: DURATION.instant, ease: EASE_SNAP };
/** Chips, steppers, colour changes. */
export const quick: Transition = { duration: DURATION.quick, ease: EASE_SNAP };
/** Screen push, card expand, tab cross-fade. */
export const standard: Transition = { duration: DURATION.standard, ease: EASE_STANDARD };
/** Sheets, add-to-cart flight, shared image. */
export const emphasis: Transition = { type: "spring", stiffness: 320, damping: 30 };
/** Payment success, Ready, tier-up. */
export const celebrate: Transition = { type: "spring", stiffness: 180, damping: 16 };

/** Push transition: in from 24px right with fade, outgoing recedes 8px. */
export const pushVariants = {
  initial: (dir: 1 | -1) => ({ opacity: 0, x: 24 * dir }),
  animate: { opacity: 1, x: 0 },
  exit: (dir: 1 | -1) => ({ opacity: 0, x: -8 * dir }),
};

/** Tab switch: cross-fade only. */
export const fadeVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};
