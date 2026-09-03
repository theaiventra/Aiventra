import type { ProbeArea, HistoryEntry, Verdict, StartupProfile } from "./types";

export const AREAS: { area: ProbeArea; label: string }[] = [
  { area: "problem_evidence", label: "Problem evidence" },
  { area: "customer_specificity", label: "Customer" },
  { area: "why_now", label: "Why now" },
  { area: "free_substitute", label: "Free substitute" },
  { area: "traction", label: "Traction" },
  { area: "business_model", label: "Business model" },
  { area: "moat", label: "Moat" },
  { area: "long_term_vision", label: "Long-term vision" },
  { area: "founder_fit", label: "Founder fit" },
];

export const DEMO_PROFILE: StartupProfile = {
  name: "Aiventra",
  oneLiner: "An AI startup consultant that interviews founders and produces an investor-readiness report.",
  industry: "B2B SaaS / AI",
  stage: "idea",
  targetCustomer: "Pre-seed founders preparing to raise",
  team: "Solo founder, technical",
  country: "India",
};

/**
 * Scripted interview. `verdict` and `missing` describe the answer the founder
 * gave to the PREVIOUS question, which is how the UI shows the follow-up.
 */
export const INTERVIEW_SCRIPT: {
  question: string;
  area: ProbeArea;
  isFollowUp?: boolean;
  verdict: Verdict;
  missing?: string;
}[] = [
  {
    question: "What problem does your product solve, and have you spoken to anyone who has it?",
    area: "problem_evidence",
    verdict: "vague",
    missing: "whether anyone has been spoken to about it",
  },
  {
    question: "You said founders 'struggle to prepare'. How do you know that — who have you actually watched struggle?",
    area: "problem_evidence",
    isFollowUp: true,
    verdict: "conceded",
    missing: "no interviews done yet",
  },
  {
    question: "Understood. Let's be precise about who this is for. Not 'founders' — describe one specific person who would use this next week.",
    area: "customer_specificity",
    verdict: "answered",
  },
  {
    question: "Why is now a good time for this? Something may have changed in technology, cost or how founders work.",
    area: "why_now",
    verdict: "vague",
    missing: "what has changed for founders recently",
  },
  {
    question: "That explains why it's buildable, not why now. What changed for the founder — is this problem worse in 2026 than it was in 2023?",
    area: "why_now",
    isFollowUp: true,
    verdict: "answered",
  },
  {
    question: "If your product did not exist, what would founders most likely do instead? For example, use a free AI tool, ask a mentor, or prepare on their own.",
    area: "free_substitute",
    verdict: "vague",
    missing: "whether the comparison has been tried",
  },
  {
    question: "You've said ChatGPT is 'generic'. Have you actually run that comparison — same startup, both tools, side by side?",
    area: "free_substitute",
    isFollowUp: true,
    verdict: "conceded",
    missing: "comparison not yet run",
  },
  {
    question: "Fair. What traction do you have — users, waitlist, anyone who has used a prototype?",
    area: "traction",
    verdict: "answered",
  },
  {
    question: "How would this make money? It helps to know who pays, roughly how much, and how often.",
    area: "business_model",
    verdict: "vague",
    missing: "how often a founder would need this",
  },
  {
    question: "How often do you expect a founder to need this? That affects whether a subscription or a one-off price fits better.",
    area: "business_model",
    isFollowUp: true,
    verdict: "answered",
  },
  {
    question: "What stops a competitor — or OpenAI — from shipping this next Tuesday?",
    area: "moat",
    verdict: "vague",
    missing: "what a competitor could not easily copy",
  },
  {
    question: "Looking ahead 5\u201310 years, what change would you like your company to create in the industry you're building for?",
    area: "long_term_vision",
    verdict: "answered",
  },
  {
    question: "Last one. What is your background with this problem, and what do you understand about it that someone new might not?",
    area: "founder_fit",
    verdict: "answered",
  },
];

export const ANALYSIS_STAGES = [
  { key: "summary", label: "Summarising the interview", ms: 900 },
  { key: "problem", label: "Validating the problem", ms: 1100 },
  { key: "market", label: "Sizing the market", ms: 1000 },
  { key: "competition", label: "Mapping competition", ms: 1200 },
  { key: "model", label: "Testing the business model", ms: 900 },
  { key: "risk", label: "Identifying critical risks", ms: 1100 },
  { key: "score", label: "Scoring investment readiness", ms: 800 },
];

export const INVESTOR_SCRIPT: string[] = [
  "Let's start where I'm most sceptical. Your report scores competition at 3.8. A founder can open ChatGPT right now and get a mock investor session for nothing. Why would anyone pay you?",
  "You say your version pushes back harder. Have you measured that, or is it an assertion? Show me the comparison.",
  "Alright. Let's talk money. You've got a subscription against a need that appears for two weeks every eighteen months. Where does the recurring revenue come from?",
  "So the honest answer is churn is built into the product. What would per-report pricing do to your economics?",
  "Your moat is listed as an investor database you haven't built. What stops me funding a team who builds it faster with more money?",
  "Here's what worries me most. You've written thirty pages of plan and a full architecture, and spoken to zero founders. Convince me this time is different from the last one.",
  "Last question, and I want a number, not an adjective. How many founders have paid you anything at all?",
];

/** Seeded empty so the dashboard shows its real empty state on first run. */
export const HISTORY: HistoryEntry[] = [];
