"use client";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    setReady(true);
  }, []);

  return (
    <button
      onClick={() => {
        const next = !dark;
        setDark(next);
        document.documentElement.classList.toggle("dark", next);
        try { localStorage.setItem("aiventra:theme", next ? "dark" : "light"); } catch {}
      }}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="grid h-7 w-7 place-items-center rounded text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 dark:text-stone-500 dark:hover:bg-stone-900 dark:hover:text-stone-100"
    >
      {ready && dark ? <Sun size={14} /> : <Moon size={14} />}
    </button>
  );
}
