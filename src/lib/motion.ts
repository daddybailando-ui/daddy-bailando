/**
 * Shared motion settings. Every animation written with the `motion` package takes its timing from
 * here, so the feel of the site can be changed in one place.
 *
 * The durations repeat the tokens in `src/app/globals.css` (`--dur-*`), in seconds; a test fails
 * if the two files disagree. Only transform and opacity are animated, so nothing moves the layout.
 * Reduced motion is applied once for the whole site by `MotionProvider` (`reducedMotion="user"`):
 * movement and scaling are switched off and opacity changes stay.
 */
import type { Transition, Variants } from "motion/react";

export const DURATION = { fast: 0.15, base: 0.25, slow: 0.45, hero: 0.6 } as const;

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_IN_OUT = [0.4, 0, 0.2, 1] as const;

/** How far content rises while it fades in, in pixels. */
export const REVEAL_DISTANCE = 16;
/** Delay between neighbouring cards, in seconds, and how many steps it can grow to. */
export const STAGGER_STEP = 0.05;
export const STAGGER_MAX_STEPS = 5;
/** Cards this early in a list are already on screen, so they are shown at once (no delay in the first paint). */
export const EAGER_CARDS = 4;

export const transitionFast: Transition = { duration: DURATION.fast, ease: EASE_OUT };
export const transitionBase: Transition = { duration: DURATION.base, ease: EASE_OUT };
export const transitionSlow: Transition = { duration: DURATION.slow, ease: EASE_OUT };

/** Delay for the card at `index`, repeating along a row so a long list never waits long. */
export function staggerDelay(index: number): number {
  return (index % (STAGGER_MAX_STEPS + 1)) * STAGGER_STEP;
}

/** Fade and rise when a block scrolls into view. */
export const revealVariants: Variants = {
  hidden: { opacity: 0, y: REVEAL_DISTANCE },
  visible: (delay: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.slow, ease: EASE_OUT, delay },
  }),
};

/** Card: small lift on hover, slight press on tap. The glow child fades in with the hover. */
export const cardVariants: Variants = {
  rest: { y: 0, scale: 1, transition: transitionBase },
  hover: { y: -4, transition: transitionBase },
  tap: { scale: 0.98, transition: transitionFast },
};
export const cardGlowVariants: Variants = {
  rest: { opacity: 0, transition: transitionBase },
  hover: { opacity: 1, transition: transitionBase },
  tap: { opacity: 1, transition: transitionFast },
};

/** Dialog: fade and grow a little (desktop), or rise from the bottom edge (phones). */
export const dialogVariants: Variants = {
  hidden: { opacity: 0, y: REVEAL_DISTANCE, scale: 0.98 },
  visible: { opacity: 1, y: 0, scale: 1, transition: transitionBase },
  exit: { opacity: 0, y: REVEAL_DISTANCE / 2, scale: 0.98, transition: transitionFast },
};
export const sheetVariants: Variants = {
  hidden: { opacity: 0, y: "100%" },
  visible: { opacity: 1, y: 0, transition: transitionSlow },
  exit: { opacity: 0, y: "100%", transition: transitionBase },
};
export const backdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: transitionBase },
  exit: { opacity: 0, transition: transitionFast },
};

/** Player bar: slides up from the bottom edge when the first song starts. */
export const playerBarVariants: Variants = {
  hidden: { y: "100%" },
  visible: { y: 0, transition: transitionSlow },
};

/** Play and pause icons swap with a small turn. */
export const iconSwapVariants: Variants = {
  hidden: { opacity: 0, scale: 0.6, rotate: -45 },
  visible: { opacity: 1, scale: 1, rotate: 0, transition: transitionFast },
  exit: { opacity: 0, scale: 0.6, rotate: 45, transition: { duration: DURATION.fast / 2, ease: EASE_OUT } },
};
