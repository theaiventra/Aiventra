/**
 * Founder profiles, startup listings and the investor side.
 *
 * Who can read what is decided by the database (Row Level Security), not here:
 * anyone, signed in or not, receives published listings and nothing else.
 */
import { getJson, request } from "./api";
import type { FullReport } from "./report-types";

export type Commitment = "full_time" | "part_time" | "student";

export interface FounderProfile {
  fullName: string;
  photoUrl?: string | null;
  role?: string | null;
  city?: string | null;
  linkedinUrl?: string | null;
  education?: string | null;
  experience?: string | null;
  previousStartups?: string | null;
  yearsInDomain?: number | null;
  commitment?: Commitment | null;
  graduationYear?: number | null;
  whyMe?: string | null;
  skills?: string[];
}

export interface Listing {
  startupId: string;
  published: boolean;
  name: string;
  oneLiner?: string | null;
  logoUrl?: string | null;
  website?: string | null;
  sector?: string | null;
  businessType?: string | null;
  stage?: string | null;
  foundedOn?: string | null;
  legalStatus?: string | null;
  dpiitRecognised?: boolean;
  city?: string | null;
  problem?: string | null;
  solution?: string | null;
  targetCustomer?: string | null;
  whyNow?: string | null;
  demoUrl?: string | null;
  deckUrl?: string | null;
  productStatus?: string | null;
  usersCount?: number | null;
  payingCustomers?: number | null;
  monthlyRevenueInr?: number | null;
  growthNote?: string | null;
  revenueModel?: string | null;
  pricing?: string | null;
  teamSize?: number | null;
  cofounders?: string | null;
  advisors?: string | null;
  raising?: boolean;
  raiseAmountInr?: number | null;
  instrument?: string | null;
  useOfFunds?: string | null;
  raisedSoFarInr?: number | null;
  currentInvestors?: string | null;
  grants?: string | null;
  asks?: string | null;
  /* set by the server or by Aiventra */
  reportId?: string | null;
  publishedAt?: string | null;
  tractionVerified?: boolean;
  updatedAt?: string | null;
}

export interface FounderStartup {
  id: string;
  name: string;
  listing: Listing | null;
  defaults: { name: string; oneLiner: string; sector: string; stage: string; targetCustomer: string };
  latestReport: { id: string; overall: number; headline: string; createdAt: string; tier: Tier } | null;
}

export interface Investor {
  fullName: string;
  firm?: string | null;
  role?: string | null;
  investorType?: string | null;
  linkedinUrl?: string | null;
  contactEmail?: string | null;
  sectors?: string[];
  stages?: string[];
  ticketSize?: string | null;
  approved?: boolean;
}

export interface IntroRequest {
  id: string;
  startupId: string;
  startupName: string;
  message: string;
  createdAt: string;
  investor: Investor | null;
}

export interface FounderOverview {
  profile: FounderProfile | null;
  startups: FounderStartup[];
  intros: IntroRequest[];
}

export type Tier = 1 | 2 | 3;

export interface StartupCardData {
  startupId: string;
  name: string;
  oneLiner: string;
  logoUrl?: string | null;
  sector: string;
  stage: string;
  city: string;
  raising: boolean;
  raiseAmountInr?: number | null;
  tractionVerified: boolean;
  dpiitRecognised: boolean;
  overall: number | null;
  reportIntegrity?: "verified" | "unverified" | "invalid";
  tier: Tier | null;
  headline: string;
  reportDate?: string | null;
  updatedAt?: string | null;
  founder: { name: string; photoUrl?: string | null; role: string; commitment?: Commitment | null };
}

export interface StartupDetail {
  card: StartupCardData;
  listing: Listing;
  founder: FounderProfile | null;
  report: FullReport | null;
  introSent: boolean;
}

export const marketApi = {
  founder: () => getJson<FounderOverview>("/api/founder"),
  saveFounder: (p: FounderProfile) => request<FounderProfile>("/api/founder/profile", p),
  saveListing: (l: Listing) => request<Listing>("/api/founder/listing", l),

  investorMe: () => getJson<{ investor: Investor | null }>("/api/investor/me"),
  saveInvestor: (i: Investor) => request<Investor>("/api/investor/profile", i),
  browse: () => getJson<{ startups: StartupCardData[] }>("/api/investor/startups"),
  startup: (id: string) => getJson<StartupDetail>(`/api/investor/startups/${encodeURIComponent(id)}`),
  intro: (body: { startupId: string; message: string; fullName?: string; firm?: string; linkedinUrl?: string; contactEmail?: string }) =>
    request<{ id: string | null; alreadySent: boolean }>("/api/investor/intro", body),
};

/* ---------------------------------------------------------------- labels */

/** Same thresholds as the backend's tier_for. */
export function tierFor(overall: number | null | undefined): Tier | null {
  if (overall === null || overall === undefined) return null;
  return overall >= 7 ? 1 : overall >= 5 ? 2 : 3;
}

export const TIER_LABEL: Record<Tier, string> = {
  1: "Tier 1 · Investor ready",
  2: "Tier 2 · Getting there",
  3: "Tier 3 · Early",
};

export const STAGE_LABEL: Record<string, string> = {
  idea: "Idea", mvp: "Product built", revenue: "Earning revenue",
};

export const COMMITMENT_LABEL: Record<Commitment, string> = {
  full_time: "Full-time", part_time: "Part-time", student: "Student founder",
};

export const BUSINESS_TYPES = ["B2B", "B2C", "D2C", "B2B2C", "Marketplace", "SaaS"];
export const LEGAL_STATUS: Record<string, string> = {
  pvt_ltd: "Private Limited", llp: "LLP", partnership: "Partnership", not_registered: "Not registered yet",
};
export const INSTRUMENTS: Record<string, string> = {
  equity: "Equity", convertible_note: "Convertible note", isafe: "iSAFE", grant: "Grant", undecided: "Undecided",
};
export const INVESTOR_TYPES: Record<string, string> = {
  angel: "Angel investor", vc: "Venture capital", angel_network: "Angel network",
  incubator: "Incubator / accelerator", cvc: "Corporate VC", family_office: "Family office",
};
export const SKILLS = ["Tech", "Product", "Sales", "Marketing", "Design", "Operations", "Finance", "Domain"];

/** ₹ in lakh / crore, the way Indian investors read it. */
export function inr(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (n >= 1e7) return `₹${trim(n / 1e7)} Cr`;
  if (n >= 1e5) return `₹${trim(n / 1e5)} lakh`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
function trim(x: number) {
  return (Math.round(x * 100) / 100).toString();
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}
