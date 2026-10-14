"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { authEnabled, signOut, supabase } from "@/lib/supabase";
import { cn } from "./ui";

/**
 * Sign in when signed out; the account's email and Sign out when signed in.
 * Renders nothing when accounts are not configured, so a build without the
 * Supabase variables never shows a sign-in box that cannot work.
 */
export function useAccount() {
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sb = supabase();
    if (!sb) { setReady(true); return; }
    sb.auth.getSession().then(({ data }) => {
      setEmail(data.session?.user.email ?? null);
      setReady(true);
    });
    const { data } = sb.auth.onAuthStateChange((_e, session) => {
      setEmail(session?.user.email ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return { enabled: authEnabled, ready, email, signedIn: Boolean(email) };
}

export function AccountButton({ stacked = false, onDone }: {
  /** Phone menu: full-width rows instead of inline buttons. */
  stacked?: boolean;
  onDone?: () => void;
}) {
  const router = useRouter();
  const { enabled, ready, email } = useAccount();
  if (!enabled || !ready) return null;

  async function leave() {
    await signOut();
    onDone?.();
    router.push("/");
  }

  if (email) {
    return (
      <div className={cn("flex items-center", stacked ? "justify-between py-2.5" : "gap-2")}>
        <span title={email}
          className={cn("truncate text-sm text-ink-500",
            stacked ? "max-w-[60%]" : "hidden max-w-[160px] lg:inline")}>
          {email}
        </span>
        <button onClick={leave}
          className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-sm text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-950 dark:text-ink-400 dark:hover:bg-ink-900 dark:hover:text-ink-100">
          <LogOut size={14} /> Sign out
        </button>
      </div>
    );
  }

  return stacked ? (
    <div className="flex gap-6 py-2.5">
      <Link href="/login" onClick={onDone} className="text-sm text-ink-950 dark:text-ink-50">Sign in</Link>
      <Link href="/signup" onClick={onDone} className="text-sm text-ink-600 dark:text-ink-400">Create account</Link>
    </div>
  ) : (
    <Link href="/login"
      className="rounded px-2.5 py-1 text-sm text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-950 dark:text-ink-400 dark:hover:bg-ink-900 dark:hover:text-ink-100">
      Sign in
    </Link>
  );
}
