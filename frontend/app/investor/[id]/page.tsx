"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button, Chip, ErrorState, Logo, Progress, Skeleton, Textarea } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { resolveFullReport } from "@/lib/report-loader";
import type { Message } from "@/lib/types";
import type { FullReport } from "@/lib/report-types";

const MAX = 8;

export default function InvestorPage({ params }: { params: { id: string } }) {
  return <InvestorRoom key={params.id} params={params} />;
}

function InvestorRoom({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [report, setReport] = useState<FullReport | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setThinking(true);
    void (async () => {
      const r = await resolveFullReport(params.id);
      if (cancelled) return;
      if (!r) { setError("No report found for this session."); return; }
      setReport(r);
      const { reply } = await api.investorChallenge(r.profile, r, []);
      if (!cancelled) setMessages([reply]);
    })().catch(e => { if (!cancelled) setError(e instanceof ApiError ? e.message : String(e)); })
      .finally(() => { if (!cancelled) setThinking(false); });
    return () => { cancelled = true; };
  }, [params.id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, thinking]);

  const exchanges = messages.filter((m) => m.role === "founder").length;
  const finished = exchanges >= MAX;

  async function send() {
    const text = draft.trim();
    if (!text || thinking || finished || !report) return;
    setDraft(""); setError(null);
    const next: Message[] = [...messages, { id: `u${messages.length}`, role: "founder", text }];
    setMessages(next); setThinking(true);
    try {
      const { reply } = await api.investorChallenge(report.profile, report as never, next);
      setMessages((m) => [...m, reply]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      setDraft(text); setMessages(messages);
    } finally { setThinking(false); }
  }

  return (
    <div className="flex h-screen flex-col">
      <header className="shrink-0 border-b border-ink-200 dark:border-ink-800">
        <div className="mx-auto flex h-14 max-w-[760px] items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>
            <Chip tone="risk">Hard mode</Chip>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href={`/report/${params.id}`} aria-label="Back to report"
              className="grid h-7 w-7 place-items-center rounded text-ink-400 hover:bg-ink-100 hover:text-ink-900 dark:hover:bg-ink-900 dark:hover:text-ink-100">
              <X size={15} />
            </Link>
          </div>
        </div>
        <div className="mx-auto max-w-[760px] px-6 pb-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-ink-500 dark:text-ink-400">Seed investor · pushing on your weakest scores</span>
            <span className="num text-ink-400">{exchanges} of {MAX}</span>
          </div>
          <Progress value={(exchanges / MAX) * 100} />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] space-y-7 px-6 py-10">
          {!messages.length && !error && <Skeleton className="h-6 w-3/4" />}
          {messages.map((m) =>
            m.role === "founder" ? (
              <div key={m.id} className="animate-fade-up flex justify-end">
                <p className="max-w-[85%] rounded-lg rounded-br-sm bg-ink-900 px-4 py-2.5 text-sm text-white dark:bg-ink-100 dark:text-ink-900">
                  {m.text}
                </p>
              </div>
            ) : (
              <p key={m.id} className="animate-fade-up text-lg leading-relaxed text-ink-900 dark:text-ink-100">
                {m.text}
              </p>
            )
          )}
          {thinking && (
            <div className="flex gap-1.5" aria-label="Thinking">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 animate-pulse2 rounded-full bg-ink-400 dark:bg-ink-600"
                  style={{ animationDelay: `${i * 0.16}s` }} />
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="shrink-0 border-t border-ink-200 bg-ink-50 dark:border-ink-800 dark:bg-ink-950">
        <div className="mx-auto max-w-[760px] space-y-3 px-6 py-4">
          {error && <ErrorState body={error} onRetry={() => setError(null)} />}
          {finished ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-600 dark:text-ink-400">Session over.</p>
              <Button onClick={() => router.push(`/report/${params.id}`)}>Back to report</Button>
            </div>
          ) : (
            <>
              <Textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }}
                placeholder="Answer as you would in the room." disabled={thinking || !report}
                aria-label="Your answer" />
              <div className="flex justify-end">
                <Button onClick={send} disabled={!draft.trim() || thinking} loading={thinking}>Send</Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
