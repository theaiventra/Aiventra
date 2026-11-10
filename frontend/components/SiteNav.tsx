"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import { quick } from "@/lib/motion";
import { AccountButton, useAccount } from "./AccountButton";
import { ThemeToggle } from "./ThemeToggle";
import { HelpPanel } from "./Term";
import { SettingsLink } from "@/components/SettingsPanel";
import { Logo, cn } from "./ui";

/**
 * One header for the whole site: the logo in a white capsule on the left, the
 * links in a black "island" in the centre, Start in a blue capsule on the right.
 *
 * Three rules it exists to enforce:
 *   1. The logo always goes to the landing page, from every screen.
 *   2. There is always a way home, on every page, including on a phone.
 *   3. Sign in / Sign out is always reachable.
 */

export const NAV_LINKS = [
  { href: "/", label: "Overview" },
  { href: "/#how", label: "How it works" },
  { href: "/report/aiventra", label: "Sample report" },
  { href: "/#faq", label: "FAQ" },
  { href: "/dashboard", label: "My analyses" },
] as const;

function isActive(path: string, href: string) {
  if (href.includes("#")) return false;
  return href === "/" ? path === "/" : path.startsWith(href);
}

/** Thin strip above the header. Landing page only, and only for people it applies to. */
export function Announcement() {
  const { enabled, ready, signedIn } = useAccount();
  if (!enabled || !ready || signedIn) return null;
  return (
    <div className="no-print flex min-h-9 flex-wrap items-center justify-center gap-x-2.5 gap-y-1 bg-paper-deep px-4 py-2 text-center text-[12.5px] text-ink-700 dark:bg-ink-900 dark:text-ink-300">
      <span className="rounded-full bg-ink-950 px-2 py-[2px] font-mono text-mono-xs uppercase text-white dark:bg-ink-50 dark:text-ink-950">New</span>
      Aiventra now remembers your startup between sessions.
      <Link href="/login" className="font-medium text-accent-600 hover:underline dark:text-accent-400">
        Sign in to try it &rarr;
      </Link>
    </div>
  );
}

export function SiteNav({
  wide, cta = true, compact = false,
}: {
  wide?: boolean;
  /** Hide the Start capsule on screens that already have one. */
  cta?: boolean;
  /** Drop the links — for the interview and pitch room, where leaving mid-flow loses work. */
  compact?: boolean;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="no-print sticky top-0 z-50 px-3 pt-3 sm:px-6">
      <div className={cn(
        "mx-auto grid grid-cols-[1fr_auto] items-center gap-3",
        !compact && "lg:grid-cols-[1fr_auto_1fr]",
        wide ? "max-w-wide" : "max-w-app"
      )}>
        {/* left: logo capsule */}
        <Link href="/" aria-label="Aiventra home"
          className="flex h-[54px] items-center justify-self-start rounded-full border border-ink-200/80 bg-white/85 px-5 backdrop-blur-xl transition-colors hover:border-ink-300 dark:border-ink-800 dark:bg-ink-900/85">
          <Logo size={21} />
        </Link>

        {/* centre: the black island */}
        {!compact && (
          <nav aria-label="Main"
            className="hidden h-[54px] items-center gap-0.5 rounded-full bg-ink-950 px-1.5 shadow-float lg:flex dark:border dark:border-ink-800 dark:bg-ink-900">
            {NAV_LINKS.map((n) => {
              const on = isActive(path, n.href);
              return (
                <Link key={n.href} href={n.href}
                  className={cn(
                    "flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors",
                    on ? "bg-ink-800 text-white" : "text-ink-400 hover:bg-white/[0.06] hover:text-white"
                  )}>
                  {on && <span className="h-1.5 w-1.5 rounded-full bg-accent-500" aria-hidden="true" />}
                  {n.label}
                </Link>
              );
            })}
          </nav>
        )}

        {/* right: tools, account, Start */}
        <div className="flex items-center gap-1.5 justify-self-end">
          <div className="hidden items-center gap-1 sm:flex">
            <HelpPanel />
            <SettingsLink />
            <ThemeToggle />
          </div>
          {!compact && <div className="hidden xl:block"><AccountButton /></div>}
          {cta && !compact && (
            <Link href="/onboarding"
              className="group hidden h-[54px] items-center gap-3 rounded-full bg-accent pl-5 pr-1.5 text-sm font-medium text-white shadow-glow transition-colors hover:bg-accent-700 sm:flex">
              Start
              <span className="grid h-[42px] w-[42px] place-items-center rounded-full bg-ink-950 transition-transform duration-300 group-hover:translate-x-0.5">
                <ArrowRight size={16} />
              </span>
            </Link>
          )}
          {!compact && (
            <button
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="grid h-[54px] w-[54px] place-items-center rounded-full border border-ink-200/80 bg-white/85 text-ink-700 backdrop-blur-xl transition-colors hover:text-ink-950 xl:hidden dark:border-ink-800 dark:bg-ink-900/85 dark:text-ink-300 dark:hover:text-white"
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          )}
        </div>
      </div>

      {/* Phone and tablet menu. Below lg the island is hidden, so every link lives here. */}
      <AnimatePresence>
        {open && !compact && (
          <motion.nav
            aria-label="Menu"
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            transition={quick}
            className={cn("surface mx-auto mt-2 p-3 xl:hidden", wide ? "max-w-wide" : "max-w-app")}
          >
            {NAV_LINKS.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
                className={cn(
                  "block rounded-lg px-3 py-2.5 text-[15px] lg:hidden",
                  isActive(path, n.href)
                    ? "bg-ink-950/[0.05] text-ink-950 dark:bg-white/[0.06] dark:text-ink-50"
                    : "text-ink-600 dark:text-ink-400"
                )}>
                {n.label}
              </Link>
            ))}
            <Link href="/onboarding" onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-[15px] font-medium text-accent-600 sm:hidden dark:text-accent-400">
              Start an analysis &rarr;
            </Link>
            <Link href="/settings" onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-[15px] text-ink-600 dark:text-ink-400">
              Settings
            </Link>
            <div className="mt-1 flex items-center justify-between border-t border-ink-200 px-3 pt-1 dark:border-ink-800">
              <AccountButton stacked onDone={() => setOpen(false)} />
              <div className="flex items-center gap-1 sm:hidden">
                <HelpPanel />
                <ThemeToggle />
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
