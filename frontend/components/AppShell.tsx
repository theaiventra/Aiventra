"use client";
import { SiteNav } from "./SiteNav";
import { cn } from "./ui";

/**
 * Page frame for the signed-in-feeling screens. The header itself lives in
 * SiteNav so there is exactly one navigation implementation in the app — the
 * previous version had its own, with a logo that went to /dashboard instead of
 * the landing page.
 */
export function AppShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen">
      <SiteNav wide={wide} />
      <main className={cn("mx-auto px-6 py-14 lg:px-10", wide ? "max-w-wide" : "max-w-app")}>
        {children}
      </main>
    </div>
  );
}
