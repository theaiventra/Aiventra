"use client";
import { motion, useReducedMotion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    setReady(true);
  }, []);

  return (
    <motion.button
      whileTap={reduce ? undefined : { scale: 0.9 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      onClick={() => {
        const next = !dark;
        setDark(next);
        document.documentElement.classList.toggle("dark", next);
        try { localStorage.setItem("aiventra:theme", next ? "dark" : "light"); } catch {}
      }}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="grid h-6 w-6 place-items-center rounded text-ink-400 transition-colors hover:text-ink-950 dark:hover:text-ink-100"
    >
      <motion.span key={String(ready && dark)} initial={{ opacity: 0, rotate: -30 }}
        animate={{ opacity: 1, rotate: 0 }} transition={{ duration: 0.2 }}>
        {ready && dark ? <Sun size={13} /> : <Moon size={13} />}
      </motion.span>
    </motion.button>
  );
}
