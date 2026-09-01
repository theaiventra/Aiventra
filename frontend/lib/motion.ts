import type { Transition, Variants } from "framer-motion";

/**
 * Motion language.
 *
 * Two families only: springs for anything the user causes, eased curves for
 * anything that arrives on its own. Mixing them is what makes interfaces feel
 * unresolved.
 */

export const spring: Transition = { type: "spring", stiffness: 420, damping: 38, mass: 0.9 };
export const springSoft: Transition = { type: "spring", stiffness: 260, damping: 32 };
export const ease = [0.16, 1, 0.3, 1] as const;
export const enter: Transition = { duration: 0.55, ease };
export const quick: Transition = { duration: 0.22, ease };

/** Sections arriving on scroll. Small distance, generous duration. */
export const revealUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: enter },
};

export const revealFade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.7, ease } },
};

/** Children arrive in sequence, never together. */
export const stagger = (delay = 0.05, initial = 0.04): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: delay, delayChildren: initial } },
});

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: enter },
};

/** Page-level transition. Deliberately restrained: a long slide reads as slow. */
export const pageVariants: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.32, ease } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.18, ease } },
};

/** Viewport config used everywhere, so reveal timing is consistent. */
export const viewport = { once: true, margin: "-12% 0px -8% 0px" } as const;
