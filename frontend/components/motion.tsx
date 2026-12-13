"use client";
import { useReducedMotion } from "@/lib/useReducedMotion";
import {
  animate, motion, useInView, type Variants,
} from "framer-motion";
import * as React from "react";
import { enter, revealUp, spring, stagger, staggerItem, viewport } from "@/lib/motion";

/* ---------------- reveal on scroll ---------------- */

export function Reveal({
  children, delay = 0, y = 14, className, as = "div",
}: {
  children: React.ReactNode; delay?: number; y?: number; className?: string;
  as?: "div" | "section" | "li" | "header";
}) {
  const reduce = useReducedMotion();
  const Comp = motion[as] as typeof motion.div;
  return (
    <Comp
      className={className}
      initial={{ opacity: 0, y }}
      animate={reduce ? { opacity: 1, y: 0 } : undefined}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewport}
      transition={reduce ? { duration: 0 } : { ...enter, delay }}
    >
      {children}
    </Comp>
  );
}

/** Parent that sequences its children. Pair with <StaggerItem>. */
export function Stagger({
  children, className, gap = 0.055, initial = 0.03, as = "div",
}: {
  children: React.ReactNode; className?: string; gap?: number; initial?: number;
  as?: "div" | "ul" | "ol" | "section";
}) {
  const reduce = useReducedMotion();
  const Comp = motion[as] as typeof motion.div;
  return (
    <Comp className={className} initial="hidden" animate={reduce ? "show" : undefined} whileInView="show" viewport={viewport}
      variants={reduce ? stagger(0, 0) : stagger(gap, initial)}>
      {children}
    </Comp>
  );
}

export function StaggerItem({
  children, className, as = "div",
}: { children: React.ReactNode; className?: string; as?: "div" | "li" }) {
  const reduce = useReducedMotion();
  const Comp = motion[as] as typeof motion.div;
  return <Comp className={className} variants={reduce ? { hidden: { opacity: 1, y: 0 }, show: { opacity: 1, y: 0, transition: { duration: 0 } } } : staggerItem}>{children}</Comp>;
}

/* ---------------- numerals that count ---------------- */

export function CountUp({
  to, decimals = 1, duration = 1.1, className, suffix = "",
}: { to: number; decimals?: number; duration?: number; className?: string; suffix?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduce = useReducedMotion();
  // The authoritative score must be present even before hydration or scrolling.
  // Animate subsequent changes only; the initial render must never invent a zero.
  const [val, setVal] = React.useState(to);
  const current = React.useRef(to);

  React.useEffect(() => {
    if (!inView || reduce || current.current === to) {
      current.current = to;
      setVal(to);
      return;
    }
    const controls = animate(current.current, to, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        current.current = v;
        setVal(v);
      },
    });
    return () => controls.stop();
  }, [inView, to, duration, reduce]);

  return (
    <span ref={ref} className={className}>
      {(reduce || !inView ? to : val).toFixed(decimals)}{suffix}
    </span>
  );
}

/* ---------------- bars and rings ---------------- */

export function Bar({
  value, tone = "bg-ink-950 dark:bg-ink-100", delay = 0, height = "h-[3px]",
}: { value: number; tone?: string; delay?: number; height?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={`w-full overflow-hidden rounded-full bg-ink-200 dark:bg-ink-800 ${height}`}>
      <motion.div
        className={`h-full rounded-full ${tone}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        initial={reduce ? false : { width: 0 }}
        whileInView={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        viewport={viewport}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay }}
      />
    </div>
  );
}

/* ---------------- interactive wrappers ---------------- */

/** Press feedback. Subtle enough to feel physical rather than bouncy. */
export function Pressable({
  children, className, onClick, disabled, ariaLabel,
}: {
  children: React.ReactNode; className?: string; onClick?: () => void;
  disabled?: boolean; ariaLabel?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button" onClick={onClick} disabled={disabled} aria-label={ariaLabel}
      className={className}
      whileHover={reduce || disabled ? undefined : { y: -1 }}
      whileTap={reduce || disabled ? undefined : { scale: 0.985, y: 0 }}
      transition={spring}
    >
      {children}
    </motion.button>
  );
}

/** Row that lifts a hairline on hover. Used in lists instead of cards. */
export function HoverRow({
  children, className,
}: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} whileHover={{ x: 2 }} transition={spring}>
      {children}
    </motion.div>
  );
}

export const fadeVariants: Variants = revealUp;
