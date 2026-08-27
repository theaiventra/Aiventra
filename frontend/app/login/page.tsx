"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthLayout, OAuthButtons } from "@/components/AuthLayout";
import { Button, Divider, Field, Input } from "@/components/ui";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string>();
  const [loading, setLoading] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) { setErr("Enter a valid email address."); return; }
    if (pw.length < 8) { setErr("Password must be at least 8 characters."); return; }
    setErr(undefined); setLoading(true);
    setTimeout(() => router.push("/dashboard"), 700);
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Pick up where you left off."
      footer={<>New here? <Link href="/onboarding" className="text-stone-900 underline underline-offset-4 dark:text-stone-100">Start an analysis</Link> — no account needed.</>}
    >
      <OAuthButtons />
      <div className="my-5 flex items-center gap-3">
        <Divider className="flex-1" />
        <span className="text-xs text-stone-400">or</span>
        <Divider className="flex-1" />
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" error={err && err.includes("email") ? err : undefined}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.edu" autoComplete="email" />
        </Field>
        <Field label="Password" error={err && err.includes("Password") ? err : undefined}>
          <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
        </Field>
        <div className="flex justify-end">
          <Link href="/forgot" className="text-sm text-stone-500 hover:text-stone-900 dark:hover:text-stone-200">Forgot password?</Link>
        </div>
        <Button type="submit" loading={loading} className="w-full" size="lg">Sign in</Button>
      </form>
    </AuthLayout>
  );
}
