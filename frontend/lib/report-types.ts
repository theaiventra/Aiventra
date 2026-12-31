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

export interface Priority {
  rank: number;
  action: string;
  why: string;
  timeEstimate: string;
  /** A checkable condition, so they know when it is actually done. */
  doneWhen: string;
}

export interface ValidationQuestion {
  question: string;
  whyAsk: string;
  whatWouldChangeYourMind: string;
}

export interface BiggestRisk {
  risk: string;
  whyFatal: string;
  killCondition: string;
  cheapestTest: string;
}

export interface PivotOption {
  rank: number;
  pivot: string;
  /** Never a verdict — the condition that would make this right. */
  trigger: string;
  keeps: string;
  changes: string;
  difficulty: "low" | "medium" | "high";
}

export interface RaiseMilestone {
  order: number;
  milestone: string;
  whyInvestorsCare: string;
  doneWhen: string;
}

export interface ApplicationTarget {
  kind: "incubator" | "accelerator" | "competition" | "grant" | "programme";
  whatKind: string;
  whatTheyLookFor: string;
  whenReady: string;
}

export interface DecisionPlan {
  oneThing: string;
  thisWeek: Priority[];
  customerQuestions: ValidationQuestion[];
  biggestRisk: BiggestRisk;
  pivots: PivotOption[];
  pivotNote: string;
  milestones: RaiseMilestone[];
  readyToRaise: "not_yet" | "nearly" | "yes";
  readinessAssessed?: boolean | null;
  raiseNote: string;
  applyTo: ApplicationTarget[];
}

export interface MarketSignal {
  kind: "funding" | "acquisition" | "launch" | "shutdown" | "regulation" | "other";
  headline: string;
  who: string;
  /** Only ever what the source states. */
  amount: string;
  date: string;
  soWhat: string;
  sources?: Source[];
}

export interface LiveIntelligence {
  researched: boolean;
  /** "Current" decays — this says when it was true. */
  searchedAt: string;
  heat: "quiet" | "active" | "crowded" | "consolidating" | "unknown";
  summary: string;
  signals: MarketSignal[];
  whatThisMeans: string;
  nothingFoundOn: string[];
  sources: Source[];
}

export interface MarketFinding {
  label: string;
  claim: string;
  /** Shown only when a fetched page backs it. */
  figure: string;
  period: string;
  sources?: Source[];
  verified?: boolean;
}

export interface MarketIntelligence {
  researched: boolean;
  summary: string;
  /** What the founder themselves estimated, in their own words. */
  founderEstimate: string;
  verdict: "aligned" | "founder_too_small" | "founder_too_large"
    | "not_comparable" | "no_estimate";
  gap: string;
  whatToCount: string;
  findings: MarketFinding[];
  notFound: string[];
  sources: Source[];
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

/** Where this startup stands against the alternatives. */
export interface CompetitivePosition {
  advantages: string[];
  weaknesses: string[];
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
  /** How the product gets into the customer's hands. Absent on older reports. */
  distribution?: string;
  sales: string;
  marketing: string;
  earlyAdopters: string;
  /** Ways the plan to reach customers could fail. Absent on older reports. */
  marketingRisks?: string[];
  recommendations: string[];
}

export type RiskCategory = "business" | "technical" | "market" | "execution";

export interface Risk {
  id: string;
  title: string;
  severity: Severity;
  /** Absent on reports saved before risks were grouped by kind. */
  category?: RiskCategory;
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

/* ---------- rejection risks ---------- */

/** One reason a selection panel is likely to say no. The field names match the
 *  backend's RejectionRisk exactly; do not rename one. */
export interface RejectionRisk {
  rank: number;
  checklist_item: string;
  risk: string;
  /** The founder's exact words, or null. Never a paraphrase. */
  founder_quote: string | null;
  panel_question: string;
  first_fix: string;
}

/* ---------- screening checklist ---------- */

/** yes: the founder's own words meet the bar. no: asked, bar not met.
 *  not_asked: the interview never raised it, so it is left out of the score.
 *  not_checked: the check failed, so it is left out of the score. */
export type ScreeningAnswer = "yes" | "no" | "not_asked" | "not_checked";

export interface ScreeningItem {
  id: string;
  area: string;
  question: string;
  countsAsYes: string;
  /** Which published selection criteria or research the question comes from. */
  basedOn: string;
  weight: number;
  answer: ScreeningAnswer;
  /** The weight when the answer is yes, otherwise 0. */
  points: number;
  /** The founder's exact words behind a yes. */
  proof: string;
  /** For a no: what would turn it into a yes. */
  note: string;
}

export interface ScreeningArea {
  area: string;
  earned: number;
  possible: number;
}

/** The model answers yes or no and quotes the founder; the server checks the
 *  quote and adds up the score. Nothing here is a number the model chose. */
export interface Screening {
  version: string;
  /** False on reports saved before the checklist existed, or when it could not run. */
  available: boolean;
  score: number;
  earned: number;
  /** Points of the questions answered yes or no. */
  possible: number;
  /** Points of every question on the checklist. */
  totalPossible: number;
  yes: number;
  no: number;
  notAsked: number;
  notChecked: number;
  areas: ScreeningArea[];
  items: ScreeningItem[];
}

export interface FullReport {
  id: string;
  signature?: string | null;
  profile: StartupProfile;
  founder: string;
  createdAt: string;
  overall: number;
  headline: string;
  scores: CategoryScore[];
  executive: {
    strengths: string[];
    /** Absent on reports saved before the summary carried weaknesses. */
    weaknesses?: string[];
    /** The critical risks: what could stop this succeeding. */
    risks: string[];
    /** Recommended actions, most important first. */
    nextSteps: string[];
  };
  problem: ProblemValidation;
  market: MarketCard[];
  competitors: Competitor[];
  competitive?: CompetitiveIntelligence;
  competitivePosition?: CompetitivePosition;
  marketResearch?: MarketIntelligence;
  live?: LiveIntelligence;
  plan?: DecisionPlan;
  businessModel: BusinessModel;
  gtm: GoToMarket;
  risks: Risk[];
  swot: Swot;
  investor: InvestorPerspective;
  questions: InvestorQuestion[];
  roadmap: RoadmapItem[];
  checklist: ChecklistItem[];
  /** The yes/no screening checklist. Absent on reports saved before it existed. */
  screening?: Screening;
  /** At most three, picked by the backend (app/rejection.py). Founder only.
   *  Absent or empty on older reports and while the backend switch is off. */
  rejection_risks?: RejectionRisk[];
  /** The version of the risk table the block above was made from. */
  rejection_table_version?: number | null;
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
  signature?: string | null;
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
