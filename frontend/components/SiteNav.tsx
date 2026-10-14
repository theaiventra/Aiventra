"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { AccountButton } from "./AccountButton";
import { ThemeToggle } from "./ThemeToggle";
import { HelpPanel } from "./Term";
import { Button, Logo, cn } from "./ui";

/**
 * One header for the whole site.
 *
 * Three rules it exists to enforce:
 *   1. The logo always goes to the landing page, from every screen.
 *   2. There is always a way home, on every page, including on a phone.
 *   3. Sign in / Sign out is always reachable. Accounts are real (Supabase),
 *      and a sign-in page nothing links to might as well not exist.
 */

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/onboarding", label: "Start analysis" },
  { href: "/dashboard", label: "My analyses" },
  { href: "/report/aiventra", label: "Sample report" },
] as const;

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

export function SiteNav({
  wide, cta = true, compact = false,
}: {
  wide?: boolean;
  /** Hide the primary button on screens that already have one. */
  cta?: boolean;
  /** Drop the link list — for the interview and pitch room, where leaving mid-flow loses work. */
  compact?: boolean;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="no-print sticky top-0 z-50 border-b border-ink-200/70 bg-ink-50/70 backdrop-blur-xl dark:border-ink-800/70 dark:bg-ink-950/70">
      <div className={cn(
        "mx-auto flex h-14 items-center justify-between px-6 lg:px-10",
        wide ? "max-w-wide" : "max-w-app"
      )}>
        <div className="flex items-center gap-8">
          <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>

          {!compact && (
            <nav className="hidden items-center gap-1 md:flex">
              {NAV_LINKS.map((n) => (
                <Link key={n.href} href={n.href}
                  className={cn(
                    "px-2.5 py-1 text-sm transition-colors",
                    isActive(path, n.href)
                      ? "text-ink-950 dark:text-ink-50"
                      : "text-ink-500 hover:text-ink-800 dark:hover:text-ink-300"
                  )}>
                  {n.label}
                </Link>
              ))}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2">
          <HelpPanel />
          <ThemeToggle />
          {!compact && <div className="hidden md:block"><AccountButton /></div>}
          {cta && !compact && (
            <Link href="/onboarding" className="hidden sm:block">
              <Button size="sm">Start</Button>
            </Link>
          )}
          {!compact && (
            <button
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="grid h-7 w-7 place-items-center rounded text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-950 md:hidden dark:hover:bg-ink-900 dark:hover:text-ink-100"
            >
              {open ? <X size={16} /> : <Menu size={16} />}
            </button>
          )}
        </div>
      </div>

      {/* Phone menu. A hover-only nav would leave phone users with no way home. */}
      {open && !compact && (
        <nav className="border-t border-ink-200 px-6 py-3 md:hidden dark:border-ink-800">
          {NAV_LINKS.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
              className={cn(
                "block py-2.5 text-sm",
                isActive(path, n.href)
                  ? "text-ink-950 dark:text-ink-50"
                  : "text-ink-600 dark:text-ink-400"
              )}>
              {n.label}
            </Link>
          ))}
          <Link href="/settings" onClick={() => setOpen(false)}
            className="block py-2.5 text-sm text-ink-600 dark:text-ink-400">
            Settings
          </Link>
          <div className="mt-1 border-t border-ink-200 pt-1 dark:border-ink-800">
            <AccountButton stacked onDone={() => setOpen(false)} />
          </div>
        </nav>
      )}
    </header>
  );
}
