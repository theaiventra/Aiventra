"use client";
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
      <header className="no-print sticky top-0 z-40 border-b border-stone-200 bg-stone-50/85 backdrop-blur-md dark:border-stone-800 dark:bg-[#0A0A0B]/85">
        <div className={cn("mx-auto flex h-14 items-center justify-between px-6", wide ? "max-w-marketing" : "max-w-app")}>
          <div className="flex items-center gap-7">
            <Link href="/dashboard"><Logo size={24} /></Link>
            <nav className="hidden items-center gap-5 sm:flex">
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cn(
                    "text-sm transition-colors",
                    path.startsWith(n.href)
                      ? "text-stone-900 dark:text-stone-100"
                      : "text-stone-500 hover:text-stone-900 dark:text-stone-500 dark:hover:text-stone-200"
                  )}
                >
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/settings"
              className="grid h-7 w-7 place-items-center rounded-full bg-stone-200 text-xs font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-300"
            >
              OG
            </Link>
          </div>
        </div>
      </header>
      <main className={cn("mx-auto px-6 py-10", wide ? "max-w-marketing" : "max-w-app")}>{children}</main>
    </div>
  );
}
