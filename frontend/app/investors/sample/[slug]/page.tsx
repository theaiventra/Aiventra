import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/SiteNav";
import { StartupDetailView } from "@/components/market/StartupDetailView";
import { SAMPLE_STARTUPS, sampleBySlug } from "@/lib/sample-startups";

// The five samples are fixed, so their pages are built ahead of time.
export const dynamicParams = false;

export function generateStaticParams() {
  return SAMPLE_STARTUPS.map((s) => ({ slug: s.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const s = sampleBySlug(params.slug);
  return { title: s ? `${s.listing.name} (sample) · Aiventra` : "Sample startup · Aiventra" };
}

export default function SampleStartupPage({ params }: { params: { slug: string } }) {
  const s = sampleBySlug(params.slug);
  if (!s) notFound();
  return (
    <div className="min-h-screen">
      <SiteNav wide />
      <div className="mx-auto max-w-wide px-6 py-10 lg:px-10">
        <Link href="/investors?tab=sample" className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900 dark:hover:text-ink-100">
          <ArrowLeft size={14} /> Sample startups
        </Link>
        <StartupDetailView
          d={{ card: s.card, listing: s.listing, founder: s.founder, report: s.report, introSent: false }}
          signedIn={false}
          sample
        />
      </div>
    </div>
  );
}
