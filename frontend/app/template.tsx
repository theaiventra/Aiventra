"use client";
import { motion, useReducedMotion } from "framer-motion";
import { pageVariants } from "@/lib/motion";

/**
 * template.tsx remounts on every navigation, which is what makes route
 * transitions possible in the app router. Kept deliberately short — a long
 * page transition reads as a slow app.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  if (reduce) return <>{children}</>;
  return (
    <motion.div initial="hidden" animate="show" variants={pageVariants}>
      {children}
    </motion.div>
  );
}
