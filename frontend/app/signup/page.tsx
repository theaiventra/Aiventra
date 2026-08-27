"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthLayout, OAuthButtons } from "@/components/AuthLayout";
import { Button, Divider, Field, Input } from "@/components/ui";

export default function Signup() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string>();
  const [loading, setLoading] = useState(false);

  const strength = pw.length >= 12 ? "Strong" : pw.length >= 8 ? "Fair" : pw ? "Too short" : "";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) { setErr("Enter a valid email address."); return; }
    if (pw.length < 8) { setErr("Password must be at least 8 characters."); return; }
    setErr(undefined); setLoading(true);
    setTimeout(() => router.push("/dashboard"), 700);
  }

  return (
    <AuthLayout
      title="Save your report"
      subtitle="Create an account to keep your analysis and track your readiness over time."
      footer={<>Already have one? <Link href="/login" className="text-stone-900 underline underline-offset-4 dark:text-stone-100">Sign in</Link></>}
    >
      <OAuthButtons />
      <div className="my-5 flex items-center gap-3">
        <Divider className="flex-1" />
        <span className="text-xs text-stone-400">or</span>
        <Divider className="flex-1" />
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" error={err?.includes("email") ? err : undefined}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.edu" autoComplete="email" />
        </Field>
        <Field label="Password" hint="At least 8 characters." error={err?.includes("Password") ? err : undefined}>
          <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </Field>
        {strength && (
          <p className="-mt-2 text-xs text-stone-500">
            Strength: <span className="font-medium text-stone-700 dark:text-stone-300">{strength}</span>
          </p>
        )}
        <Button type="submit" loading={loading} className="w-full" size="lg">Create account</Button>
      </form>
    </AuthLayout>
  );
}
