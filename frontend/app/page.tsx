import { ArrowRight, MessageSquareQuote, Quote, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button, Divider, Eyebrow, Logo } from "@/components/ui";

const HOW = [
  { n: "01", t: "Describe your startup", b: "Three fields. No account, no deck upload, no wizard." },
  { n: "02", t: "Get interrogated", b: "Eight areas, one question at a time. Hedge and it comes back at you." },
  { n: "03", t: "Read the verdict", b: "Scored across eight categories, with the reasoning and your own words as evidence." },
];

const FEATURES = [
  { icon: MessageSquareQuote, t: "It follows up when you dodge",
    b: "A general chatbot takes your first answer and moves on. This one names what was missing and asks again — up to twice per topic, then records that you conceded." },
  { icon: Quote, t: "Every claim quotes you verbatim",
    b: "Nothing enters your report that you did not say. Figures you never mentioned are stripped server-side before the report is generated." },
  { icon: ShieldCheck, t: "Archetypes, not real people",
    b: "You practise against a seed VC, an incubator panel or an angel. No named individuals are simulated, and nothing you say trains a public profile." },
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-stone-50/85 backdrop-blur-md dark:border-stone-800 dark:bg-[#0A0A0B]/85">
        <div className="mx-auto flex h-14 max-w-marketing items-center justify-between px-6">
          <Logo size={24} />
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link href="/login" className="text-sm text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100">
              Sign in
            </Link>
            <Link href="/onboarding"><Button size="sm">Start</Button></Link>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="mx-auto max-w-marketing px-6 pb-20 pt-24">
        <div className="max-w-3xl">
          <Eyebrow>Investor readiness, before the meeting</Eyebrow>
          <h1 className="mt-5 text-display font-medium text-stone-900 dark:text-stone-50 sm:text-display-lg">
            The questions you can&rsquo;t answer,<br />asked before an investor asks them.
          </h1>
          <p className="measure mt-6 text-lg text-stone-600 dark:text-stone-400">
            Fifteen minutes of being properly interrogated about your startup. You get a scored
            readiness report that quotes your own words back as evidence — and tells you exactly
            where you&rsquo;d be taken apart.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/onboarding">
              <Button size="lg" icon={<ArrowRight size={15} />}>Start an analysis</Button>
            </Link>
            <Link href="/report/aiventra">
              <Button size="lg" variant="secondary">Read a sample report</Button>
            </Link>
          </div>
          <p className="mt-4 text-sm text-stone-500 dark:text-stone-500">
            No card, no account until you have something worth saving.
          </p>
        </div>
      </section>

      <Divider />

      {/* the aha moment, shown not told */}
      <section className="mx-auto max-w-marketing px-6 py-20">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div>
            <Eyebrow>The difference</Eyebrow>
            <h2 className="mt-4 text-h1 font-medium text-stone-900 dark:text-stone-50">
              Most AI takes your first answer.
            </h2>
            <p className="measure mt-4 text-base text-stone-600 dark:text-stone-400">
              Ask a chatbot to grill you and it will — politely, once per topic, accepting whatever
              you say. Real investors do not do that. They hear the hedge and stay on it until you
              either produce a number or admit you do not have one.
            </p>
            <p className="measure mt-4 text-base text-stone-600 dark:text-stone-400">
              That is the whole product.
            </p>
          </div>

          <div className="rounded-lg border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-950">
            <div className="space-y-4 text-sm">
              <div className="flex justify-start">
                <p className="max-w-[85%] rounded-lg rounded-bl-sm bg-stone-100 px-3.5 py-2.5 text-stone-800 dark:bg-stone-900 dark:text-stone-200">
                  What problem are you solving, and how do you know it is real?
                </p>
              </div>
              <div className="flex justify-end">
                <p className="max-w-[85%] rounded-lg rounded-br-sm bg-stone-900 px-3.5 py-2.5 text-white dark:bg-stone-100 dark:text-stone-900">
                  Founders really struggle with pitch prep — there&rsquo;s a lot of interest.
                </p>
              </div>
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">
                    Too vague
                  </span>
                  <span className="text-xs text-stone-500">no evidence it was observed rather than assumed</span>
                </div>
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-lg rounded-bl-sm border-l-2 border-amber-500 bg-stone-100 px-3.5 py-2.5 dark:bg-stone-900">
                    <span className="mb-1 block text-micro font-semibold uppercase text-amber-700 dark:text-amber-500">
                      Following up
                    </span>
                    <p className="text-stone-800 dark:text-stone-200">
                      &ldquo;A lot of interest&rdquo; from whom? Name one founder you have actually
                      watched struggle with this.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Divider />

      {/* features */}
      <section className="mx-auto max-w-marketing px-6 py-20">
        <div className="grid gap-10 md:grid-cols-3 md:gap-8">
          {FEATURES.map(({ icon: Icon, t, b }) => (
            <div key={t}>
              <Icon size={18} className="text-stone-400 dark:text-stone-500" />
              <h3 className="mt-4 text-h3 text-stone-900 dark:text-stone-100">{t}</h3>
              <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">{b}</p>
            </div>
          ))}
        </div>
      </section>

      <Divider />

      {/* how it works */}
      <section className="mx-auto max-w-marketing px-6 py-20">
        <Eyebrow>How it works</Eyebrow>
        <div className="mt-8 grid gap-px overflow-hidden rounded-lg border border-stone-200 bg-stone-200 md:grid-cols-3 dark:border-stone-800 dark:bg-stone-800">
          {HOW.map((s) => (
            <div key={s.n} className="bg-stone-50 p-6 dark:bg-[#0A0A0B]">
              <span className="num text-sm text-stone-400 dark:text-stone-600">{s.n}</span>
              <h3 className="mt-3 text-h3 text-stone-900 dark:text-stone-100">{s.t}</h3>
              <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400">{s.b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* cta */}
      <section className="mx-auto max-w-marketing px-6 pb-24">
        <div className="rounded-lg border border-stone-200 bg-white px-8 py-12 text-center dark:border-stone-800 dark:bg-stone-950">
          <h2 className="text-h1 font-medium text-stone-900 dark:text-stone-50">
            Find the hole before they do.
          </h2>
          <p className="measure mx-auto mt-3 text-base text-stone-600 dark:text-stone-400">
            Fifteen minutes now is cheaper than a meeting you cannot recover.
          </p>
          <Link href="/onboarding" className="mt-7 inline-block">
            <Button size="lg" icon={<ArrowRight size={15} />}>Start an analysis</Button>
          </Link>
        </div>
      </section>

      <footer className="border-t border-stone-200 dark:border-stone-800">
        <div className="mx-auto flex max-w-marketing flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
          <Logo size={22} />
          <p className="text-xs text-stone-500 dark:text-stone-500">
            Reports are generated from your interview answers only. Figures you never stated are removed before the report is produced.
          </p>
        </div>
      </footer>
    </div>
  );
}
