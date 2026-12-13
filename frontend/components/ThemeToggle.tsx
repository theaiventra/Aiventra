"use client";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setDark(root.classList.contains("dark"));
    const applyPreference = () => {
      let saved: string | null = null;
      try { saved = localStorage.getItem("aiventra:theme"); } catch {}
      root.classList.toggle("dark", saved === "dark" || (saved !== "light" && media.matches));
      sync();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "aiventra:theme" || event.key === null) applyPreference();
    };
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    media.addEventListener("change", applyPreference);
    window.addEventListener("storage", onStorage);
    // Reapply the saved choice after hydration and on each route mount.
    // The before-paint script alone cannot guarantee the root class survives navigation.
    applyPreference();
    setReady(true);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", applyPreference);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return (
    <motion.button
      whileTap={reduce ? undefined : { scale: 0.9 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      onClick={() => {
        const next = !document.documentElement.classList.contains("dark");
        setDark(next);
        document.documentElement.classList.toggle("dark", next);
        try { localStorage.setItem("aiventra:theme", next ? "dark" : "light"); } catch {}
      }}
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={dark}
      className="grid h-6 w-6 place-items-center rounded text-ink-400 transition-colors hover:text-ink-950 dark:hover:text-ink-100"
    >
      <motion.span key={String(ready && dark)} initial={{ opacity: 0, rotate: -30 }}
        animate={{ opacity: 1, rotate: 0 }} transition={{ duration: 0.2 }}>
        {ready && dark ? <Sun size={13} /> : <Moon size={13} />}
      </motion.span>
    </motion.button>
  );
}
