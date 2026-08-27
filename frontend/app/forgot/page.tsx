"use client";
import Link from "next/link";
import { useState } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { Button, Field, Input } from "@/components/ui";
import { MailCheck } from "lucide-react";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string>();
  const [loading, setLoading] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) { setErr("Enter a valid email address."); return; }
    setErr(undefined); setLoading(true);
    setTimeout(() => { setLoading(false); setSent(true); }, 700);
  }

  if (sent) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`If an account exists for ${email}, a reset link is on its way.`}
        footer={<Link href="/login" className="text-stone-900 underline underline-offset-4 dark:text-stone-100">Back to sign in</Link>}
      >
        <div className="flex items-center gap-3 rounded-lg border border-stone-200 p-4 dark:border-stone-800">
          <MailCheck size={18} className="text-stone-400" />
          <p className="text-sm text-stone-600 dark:text-stone-400">The link expires in 30 minutes.</p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset password"
      subtitle="We'll email you a link to set a new one."
      footer={<Link href="/login" className="text-stone-900 underline underline-offset-4 dark:text-stone-100">Back to sign in</Link>}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" error={err}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.edu" autoComplete="email" />
        </Field>
        <Button type="submit" loading={loading} className="w-full" size="lg">Send reset link</Button>
      </form>
    </AuthLayout>
  );
}
