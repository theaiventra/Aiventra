"use client";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { motion } from "framer-motion";
import { pageVariants } from "@/lib/motion";

/**
 * template.tsx remounts on every navigation, which is what makes route
 * transitions possible in the app router. Kept deliberately short — a long
 * page transition reads as a slow app.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial="hidden" animate="show" variants={reduce ? { hidden: { opacity: 1, y: 0 }, show: { opacity: 1, y: 0, transition: { duration: 0 } } } : pageVariants}>
      {children}
    </motion.div>
  );
}
