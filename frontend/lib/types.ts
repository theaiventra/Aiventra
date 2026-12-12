export type Stage = "idea" | "mvp" | "revenue";

export type Verdict = "answered" | "vague" | "unclear" | "conceded" | "dodged";

export type ProbeArea =
  | "problem_evidence"
  | "customer_specificity"
  | "why_now"
  | "free_substitute"
  | "product_state"
  | "market_size"
  | "gtm"
  | "pricing"
  | "team"
  | "execution"
  | "traction"
  | "business_model"
  | "moat"
  | "long_term_vision"
  | "founder_fit"
  | "company_setup"
  | "funding"
  | "next_steps";

export interface StartupProfile {
  name: string;
  oneLiner: string;
  industry: string;
  stage: Stage;
  targetCustomer: string;
  team: string;
  country: string;
}

export interface OpenCommitment {
  id: string;
  text: string;
}

export interface AreaState {
  area: ProbeArea;
  label: string;
  verdict: Verdict | null;
  probeCount: number;
  /** What the interview already knows here. Round-tripped so the server stays stateless. */
  known?: string;
  /** True when this was learned from another answer rather than by asking. */
  volunteered?: boolean;
}

export interface Turn {
  area?: ProbeArea;
  question: string;
  answer?: string;
  verdict?: Verdict;
}

export interface Message {
  id: string;
  role: "ai" | "founder";
  text: string;
  area?: ProbeArea;
  isFollowUp?: boolean;
  verdict?: Verdict;
  missing?: string;
  /** Short guidance on what kind of answer helps. */
  hint?: string;
  /** Plain-English definitions for business words in this question. */
  terms?: { term: string; meaning: string; example?: string }[];
  /** True when we are returning to an area so the report can cover it properly. */
  isGapFill?: boolean;
  /** True when this answers a question the founder asked. The current question
      still stands, so the transcript must not be closed on one of these. */
  isHelp?: boolean;
  /** Tappable answers, so nobody has to type a paragraph. Never contain figures. */
  options?: string[];
  /** True when several options can be true at once (kinds of evidence, channels),
      so more than one can be tapped and they are sent together as one answer.
      False when the options are alternatives and a tap sends straight away. */
  multiSelect?: boolean;
}

export interface CategoryScore {
  key: string;
  label: string;
  score: number;
  rationale: string;
}

export interface AnalysisSection {
  key: string;
  label: string;
  summary: string;
  findings: { label: string; body: string; tone: "good" | "caution" | "risk" }[];
}

export interface Recommendation {
  priority: number;
  title: string;
  body: string;
  effort: "hours" | "days" | "weeks";
}

export interface Report {
  id: string;
  profile: StartupProfile;
  createdAt: string;
  overall: number;
  scores: CategoryScore[];
  executiveSummary: string;
  strengths: string[];
  weaknesses: string[];
  criticalRisks: { title: string; body: string }[];
  sections: AnalysisSection[];
  recommendations: Recommendation[];
  investorQuestions: string[];
}

export interface HistoryEntry {
  id: string;
  name: string;
  date: string;
  overall: number;
  stage: Stage;
  kind?: "quick" | "full";
}
