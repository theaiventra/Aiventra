"use client";
import Link from "next/link";
import { useState } from "react";
import { Github, Mail } from "lucide-react";
import { AuthLayout } from "@/components/AuthLayout";
import { Button, Divider, Field, Input } from "@/components/ui";
import {
  authEnabled, sendMagicLink, signInWithGitHub, signInWithGoogle, signUpWithPassword,
} from "@/lib/supabase";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [usePassword, setUsePassword] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string>();
  const [loading, setLoading] = useState<string | null>(null);

  function fail(e: unknown) {
    setErr(e instanceof Error ? e.message : "That did not work. Try again.");
    setLoading(null);
  }

  async function oauth(kind: "google" | "github") {
    setErr(undefined); setLoading(kind);
    try { await (kind === "google" ? signInWithGoogle() : signInWithGitHub()); }
    catch (e) { fail(e); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) { setErr("Enter a valid email address."); return; }
    setErr(undefined); setLoading("email");
    try {
      if (usePassword) {
        if (pw.length < 8) { setErr("Password must be at least 8 characters."); setLoading(null); return; }
        await signUpWithPassword(email, pw);
      } else {
        await sendMagicLink(email);
      }
      setSent(true); setLoading(null);
    } catch (e) { fail(e); }
  }

  if (!authEnabled) {
    return (
      <AuthLayout title="Accounts are not set up yet"
        subtitle="You can still run a full analysis without one.">
        <Link href="/onboarding"><Button size="lg" className="w-full">Start an analysis</Button></Link>
      </AuthLayout>
    );
  }

  if (sent) {
    return (
      <AuthLayout title="Check your email" subtitle={`We sent a confirmation to ${email}.`}>
        <p className="text-sm leading-relaxed text-ink-600 dark:text-ink-400">
          Open it on this device to finish creating your account.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create an account"
      subtitle="So your analyses, pivots and progress are still here next month."
      footer={<>Already have one? <Link href="/login" className="text-ink-900 underline underline-offset-4 dark:text-ink-100">Sign in</Link></>}
    >
      <div className="space-y-2.5">
        <Button variant="secondary" size="lg" className="w-full" loading={loading === "google"}
          onClick={() => void oauth("google")}>Continue with Google</Button>
        <Button variant="secondary" size="lg" className="w-full" loading={loading === "github"}
          icon={<Github size={15} />} onClick={() => void oauth("github")}>Continue with GitHub</Button>
      </div>

      <div className="my-5 flex items-center gap-3">
        <Divider className="flex-1" /><span className="text-xs text-ink-400">or</span><Divider className="flex-1" />
      </div>

      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" error={err && err.toLowerCase().includes("email") ? err : undefined}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@university.edu" autoComplete="email" />
        </Field>
        {usePassword && (
          <Field label="Password" hint="At least 8 characters."
            error={err && err.toLowerCase().includes("password") ? err : undefined}>
            <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)}
              autoComplete="new-password" />
          </Field>
        )}
        <Button type="submit" size="lg" className="w-full" loading={loading === "email"}
          icon={usePassword ? undefined : <Mail size={15} />}>
          {usePassword ? "Create account" : "Email me a sign-up link"}
        </Button>
        {err && !err.toLowerCase().includes("email") && !err.toLowerCase().includes("password") && (
          <p className="text-xs text-rose-700 dark:text-rose-400">{err}</p>
        )}
      </form>

      <button onClick={() => { setUsePassword((v) => !v); setErr(undefined); }}
        className="mt-5 text-sm text-ink-500 dark:text-ink-400 underline underline-offset-4 hover:text-ink-900 dark:hover:text-ink-200">
        {usePassword ? "Email me a link instead" : "Use a password instead"}
      </button>
    </AuthLayout>
  );
}
