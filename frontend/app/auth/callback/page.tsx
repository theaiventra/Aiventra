"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { currentSession, takeNext } from "@/lib/supabase";
import { Logo } from "@/components/ui";

/**
 * Where Google, GitHub and magic links land. The Supabase client reads the
 * token out of the URL itself; this only waits for that and moves on.
 */
export default function AuthCallback() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (let i = 0; i < 20; i++) {
        const session = await currentSession();
        if (cancelled) return;
        if (session) { router.replace(takeNext()); return; }
        await new Promise((r) => setTimeout(r, 150));
      }
      if (!cancelled) setFailed(true);
    })();
    return () => { cancelled = true; };
  }, [router]);

  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="text-center">
        <Logo size={26} />
        <p className="mt-6 text-sm text-ink-600 dark:text-ink-400">
          {failed ? "That sign-in link did not work. Try again." : "Signing you in…"}
        </p>
      </div>
    </div>
  );
}
