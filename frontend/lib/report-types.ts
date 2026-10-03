import type { StartupProfile } from "./types";

export type Tone = "good" | "caution" | "risk";
export type Severity = "critical" | "high" | "medium" | "low";
export type Effort = "hours" | "days" | "weeks";
export type Confidence = "high" | "medium" | "low";

export interface CategoryScore {
  key: string;
  label: string;
  score: number;
  reason: string;
  confidence: Confidence;
  detail: string;
  evidence?: string;
  /** The rubric band this was classified into, e.g. "3-4". */
  band?: string;
  /** What the band above requires. Empty only at the top of the scale. */
  toNextLevel?: string;
}

export interface Finding {
  label: string;
  body: string;
  tone: Tone;
}

export interface ProblemValidation {
  statement: string;
  urgency: { level: string; body: string; tone: Tone };
  frequency: { level: string; body: string; tone: Tone };
  alternatives: { name: string; body: string; tone: Tone }[];
  evidenceStrength: { level: string; body: string; tone: Tone };
  recommendations: string[];
}

export interface MarketCard {
  key: string;
  label: string;
  headline: string;
  body: string;
  tone: Tone;
  metric?: string;
}

export interface Source {
  title: string;
  url: string;
}

export interface Competitor {
  name: string;
  type: "direct" | "indirect" | "substitute";
  position: string;
  strengths: string;
  weaknesses: string;
  differentiation: string;
  opportunity: string;
  threat: Severity;
  whatItDoes?: string;
  targetCustomer?: string;
  pricing?: string;
  valueProp?: string;
  sources?: Source[];
  /** True only when a claim here traces to a page we actually fetched. */
  verified?: boolean;
}

export interface MarketGap {
  gap: string;
  evidence: string;
  opportunity: string;
  confidence: "observed" | "inferred";
}

export interface DifferentiationPlay {
  area: string;
  marketDoesToday: string;
  yourOpportunity: string;
  howToDoIt: string;
  difficulty: "low" | "medium" | "high";
  impact: "high" | "medium" | "low";
}

export interface CompetitiveIntelligence {
  researched: boolean;
  summary: string;
  competitors: Competitor[];
  gaps: MarketGap[];
  differentiation: DifferentiationPlay[];
  positioning: string;
  doNotCopy: string[];
  sources: Source[];
}

export interface BusinessModel {
  revenue: string;
  pricing: string;
  margins: string;
  scalability: string;
  recurring: string;
  risks: string[];
  recommendations: string[];
}

export interface GoToMarket {
  channels: { name: string; body: string; tone: Tone }[];
  acquisition: string;
  sales: string;
  marketing: string;
  earlyAdopters: string;
  recommendations: string[];
}

export interface Risk {
  id: string;
  title: string;
  severity: Severity;
  description: string;
  whyItMatters: string;
  mitigation: string;
}

export interface Swot {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

export interface InvestorPerspective {
  wouldInvest: "no" | "not-yet" | "yes";
  verdict: string;
  concerns: string[];
  missingEvidence: string[];
  milestones: { title: string; body: string; timeframe: string }[];
  recommendation: string;
}

export interface InvestorQuestion {
  question: string;
  why: string;
  goodAnswer: string;
  category: string;
}

export interface RoadmapItem {
  id: string;
  week: string;
  title: string;
  body: string;
  priority: Severity;
  impact: "high" | "medium" | "low";
  difficulty: "low" | "medium" | "high";
  owner: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  group: string;
}

export interface FullReport {
  id: string;
  profile: StartupProfile;
  founder: string;
  createdAt: string;
  overall: number;
  headline: string;
  scores: CategoryScore[];
  executive: {
    strengths: string[];
    risks: string[];
    nextSteps: string[];
  };
  problem: ProblemValidation;
  market: MarketCard[];
  competitors: Competitor[];
  competitive?: CompetitiveIntelligence;
  businessModel: BusinessModel;
  gtm: GoToMarket;
  risks: Risk[];
  swot: Swot;
  investor: InvestorPerspective;
  questions: InvestorQuestion[];
  roadmap: RoadmapItem[];
  checklist: ChecklistItem[];
}


/* ---------- quick overview report ---------- */

export type Depth = "quick" | "full";

export interface QuickScore {
  key: string;
  label: string;
  score: number;
  note: string;
}

export interface QuickReport {
  id: string;
  profile: StartupProfile;
  createdAt: string;
  kind: "quick";
  overall: number;
  verdict: string;
  summary: string;
  scores: QuickScore[];
  strengths: string[];
  weaknesses: string[];
  biggestRisk: string;
  riskWhy: string;
  nextStep: string;
}
