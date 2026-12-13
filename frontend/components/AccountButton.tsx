"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { authEnabled, signOut, supabase } from "@/lib/supabase";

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

  const pill =
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm text-ink-600 transition-colors " +
    "hover:bg-ink-950/5 hover:text-ink-950 dark:text-ink-400 dark:hover:bg-white/5 dark:hover:text-ink-100";

  if (email) {
    // In the header pill there is no room for an address; it is on hover instead.
    return stacked ? (
      <div className="flex items-center justify-between py-2.5">
        <span title={email} className="max-w-[60%] truncate text-sm text-ink-500 dark:text-ink-400">{email}</span>
        <button onClick={leave} className={pill}><LogOut size={14} /> Sign out</button>
      </div>
    ) : (
      <button onClick={leave} title={`Signed in as ${email}`} className={pill}>
        <LogOut size={14} /> Sign out
      </button>
    );
  }

  return stacked ? (
    <div className="flex gap-6 py-2.5">
      <Link href="/login" onClick={onDone} className="text-sm text-ink-950 dark:text-ink-50">Sign in</Link>
      <Link href="/signup" onClick={onDone} className="text-sm text-ink-600 dark:text-ink-400">Create account</Link>
    </div>
  ) : (
    <Link href="/login" className={pill}>Sign in</Link>
  );
}
