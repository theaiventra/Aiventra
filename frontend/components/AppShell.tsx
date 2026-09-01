"use client";
import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";
import { Logo, cn } from "./ui";

const NAV = [
  { href: "/dashboard", label: "Analyses" },
  { href: "/settings", label: "Settings" },
];

export function AppShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  const path = usePathname();
  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-50 border-b border-ink-200/70 bg-ink-50/70 backdrop-blur-xl dark:border-ink-800/70 dark:bg-ink-950/70">
        <div className={cn("mx-auto flex h-14 items-center justify-between px-6 lg:px-10", wide ? "max-w-wide" : "max-w-app")}>
          <div className="flex items-center gap-8">
            <Link href="/dashboard"><Logo size={22} /></Link>
            <nav className="hidden items-center gap-1 sm:flex">
              {NAV.map((n) => {
                const active = path.startsWith(n.href);
                return (
                  <Link key={n.href} href={n.href} className="relative px-2.5 py-1 text-sm transition-colors">
                    <span className={active ? "text-ink-950 dark:text-ink-50" : "text-ink-500 hover:text-ink-800 dark:hover:text-ink-300"}>
                      {n.label}
                    </span>
                    {active && (
                      <motion.span
                        layoutId="nav-underline"
                        className="absolute -bottom-[13px] left-2.5 right-2.5 h-px bg-ink-950 dark:bg-ink-50"
                        transition={{ type: "spring", stiffness: 420, damping: 38 }}
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link href="/settings"
              className="grid h-6 w-6 place-items-center rounded-full border border-ink-300 font-mono text-[9px] text-ink-500 transition-colors hover:border-ink-950 hover:text-ink-950 dark:border-ink-700 dark:hover:border-ink-300 dark:hover:text-ink-100">
              OG
            </Link>
          </div>
        </div>
      </header>
      <main className={cn("mx-auto px-6 py-14 lg:px-10", wide ? "max-w-wide" : "max-w-app")}>{children}</main>
    </div>
  );
}
