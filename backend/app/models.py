from enum import Enum
from typing import Literal, Optional
from pydantic import BaseModel, Field


class ProbeArea(str, Enum):
    PROBLEM_EVIDENCE = "problem_evidence"
    CUSTOMER_SPECIFICITY = "customer_specificity"
    WHY_NOW = "why_now"
    FREE_SUBSTITUTE = "free_substitute"
    PRODUCT_STATE = "product_state"
    MARKET_SIZE = "market_size"
    GTM = "gtm"
    PRICING = "pricing"
    TEAM = "team"
    EXECUTION = "execution"
    TRACTION = "traction"
    BUSINESS_MODEL = "business_model"
    MOAT = "moat"
    LONG_TERM_VISION = "long_term_vision"
    FOUNDER_FIT = "founder_fit"
    # Added for the screening checklist (app/screening.py). Ten of its questions
    # were about things the interview never raised. These three areas raise them,
    # in as few questions as will still get an answer.
    COMPANY_SETUP = "company_setup"
    FUNDING = "funding"
    NEXT_STEPS = "next_steps"


# Shown to the user in the progress rail. Deliberately plain: "Moat" and
# "Traction" meant nothing to the first people who used this.
AREA_LABELS: dict[ProbeArea, str] = {
    ProbeArea.PROBLEM_EVIDENCE: "The problem",
    ProbeArea.CUSTOMER_SPECIFICITY: "Who it is for",
    ProbeArea.WHY_NOW: "Timing",
    ProbeArea.FREE_SUBSTITUTE: "Alternatives",
    ProbeArea.PRODUCT_STATE: "What exists today",
    ProbeArea.MARKET_SIZE: "How many people",
    ProbeArea.GTM: "Reaching customers",
    ProbeArea.PRICING: "What you would charge",
    ProbeArea.TEAM: "Who is building it",
    ProbeArea.EXECUTION: "How fast you move",
    ProbeArea.TRACTION: "Early results",
    ProbeArea.BUSINESS_MODEL: "Making money",
    ProbeArea.MOAT: "Staying ahead",
    ProbeArea.LONG_TERM_VISION: "Long-term vision",
    ProbeArea.FOUNDER_FIT: "Your background",
    ProbeArea.COMPANY_SETUP: "Company basics",
    ProbeArea.FUNDING: "Money and support",
    ProbeArea.NEXT_STEPS: "Plan and risks",
}

# What each question is trying to learn. Same research objective as before,
# stated neutrally so the generated question guides rather than challenges.
AREA_INTENT: dict[ProbeArea, str] = {
    ProbeArea.PROBLEM_EVIDENCE:
        "what problem the product solves, and whether they have observed it or spoken to anyone about it",
    ProbeArea.CUSTOMER_SPECIFICITY:
        "which specific group of people or organisations the product is for",
    ProbeArea.WHY_NOW:
        "what has changed recently that makes this a good time for the product",
    ProbeArea.FREE_SUBSTITUTE:
        "what their target customers would most likely do instead if this product did not exist",
    ProbeArea.PRODUCT_STATE:
        "what actually exists and works today as opposed to what is planned, and which part is "
        "technically the hardest",
    ProbeArea.MARKET_SIZE:
        "roughly how many people or organisations have this problem, and how they arrived at that",
    ProbeArea.GTM:
        "how they would actually reach their first customers, and which route they would start with",
    ProbeArea.PRICING:
        "what they would charge, how they arrived at that figure, and what it costs them to serve one customer",
    ProbeArea.TEAM:
        "who is building this, what each person does, and what skills are missing",
    ProbeArea.EXECUTION:
        "what they have actually finished and shipped recently, and how long it took from deciding to doing",
    ProbeArea.TRACTION:
        "any early results they have measured so far, such as users, sign-ups, revenue or repeat usage",
    ProbeArea.BUSINESS_MODEL:
        "how the product would make money: who pays, roughly how much, and how often",
    ProbeArea.MOAT:
        "what would make it difficult for a competitor to build and match the same thing",
    ProbeArea.LONG_TERM_VISION:
        "what change they would like their company to create in their industry over the next five to ten years",
    ProbeArea.FOUNDER_FIT:
        "their background with this problem and what they understand about it that others might not",
    ProbeArea.COMPANY_SETUP:
        "the practical setup of the company: whether anyone works on it full time, whether it is "
        "registered, whether the founders have agreed the ownership split in writing, and whether "
        "they have a mentor or advisor and what that person has helped with",
    ProbeArea.FUNDING:
        "how many months they can keep going on the money they have, what they would spend new "
        "funding on, and what specific help they want from an incubator",
    ProbeArea.NEXT_STEPS:
        "their next two milestones with target dates, the biggest risk to the startup and what they "
        "are doing about it, and one thing they have changed because of customer or mentor feedback",
}

# Short, optional guidance shown under the question. Only where it genuinely helps.
AREA_HINTS: dict[ProbeArea, str] = {
    ProbeArea.PROBLEM_EVIDENCE:
        "Share what you have seen or heard from people who have this problem. If you have not looked into it yet, saying so is a useful answer.",
    ProbeArea.CUSTOMER_SPECIFICITY:
        "A narrower description helps. For example, \u201cfinal-year students applying for internships\u201d is clearer than \u201cstudents\u201d.",
    ProbeArea.WHY_NOW:
        "This might be a change in technology, cost, regulation or customer behaviour. If nothing specific has changed, you can say that.",
    ProbeArea.FREE_SUBSTITUTE:
        "For example: use a free tool, pay for something else, do it manually, or carry on as they are.",
    ProbeArea.PRODUCT_STATE:
        "Only what works today. A rough prototype is a fine answer, and so is \u201cnothing yet, just the idea\u201d.",
    ProbeArea.MARKET_SIZE:
        "A rough estimate is genuinely fine \u2014 \u201cabout 4,000 students in my city\u201d is more useful than a huge number with no basis. If you have not worked it out, say so.",
    ProbeArea.GTM:
        "For example: your own campus, a community you are part of, social media, partnerships, or paid ads.",
    ProbeArea.PRICING:
        "If you have not decided, describing your current thinking is fine. It also helps to know roughly what one customer costs you to serve.",
    ProbeArea.TEAM:
        "Solo is a perfectly good answer. It helps to know which skills you are missing.",
    ProbeArea.EXECUTION:
        "Anything you finished counts \u2014 a landing page, a demo, a conversation you set up. Roughly how long it took is the useful part.",
    ProbeArea.TRACTION:
        "This could be users, sign-ups, customers, revenue, repeat usage or a waiting list. If you have not launched yet, you can say so.",
    ProbeArea.BUSINESS_MODEL:
        "If pricing is not decided yet, describing your current thinking is fine.",
    ProbeArea.MOAT:
        "This might be data you collect over time, a partnership, a technical advantage, or something else.",
    ProbeArea.LONG_TERM_VISION:
        "Think beyond what your product does today. There is no need to predict the future accurately \u2014 a rough direction is fine, and \u201cI have not thought that far ahead yet\u201d is a perfectly good answer.",
    ProbeArea.FOUNDER_FIT:
        "Relevant work, study, or personal experience with the problem all count.",
    ProbeArea.COMPANY_SETUP:
        "Tick what is true today. If you have a mentor, their name and what they helped with is the useful part. None of these yet is a fine answer.",
    ProbeArea.FUNDING:
        "A rough number of months is fine, and so is \u201cwe have not raised or spent anything yet\u201d. For help, think of a lab, a kind of mentor, customers or funding.",
    ProbeArea.NEXT_STEPS:
        "Two milestones with rough dates is enough. For the risk, say what you are doing about it.",
}

# Questions about the future cannot be judged the way factual ones are. An
# uncertain answer here is honest, not evasive, so these areas never receive a
# "vague" or "dodged" label.
SPECULATIVE_AREAS: set["ProbeArea"] = set()


class Verdict(str, Enum):
    ANSWERED = "answered"
    PARTIAL = "vague"          # responsive but thin. Value kept for compatibility.
    UNCLEAR = "unclear"        # they misread the question. Our fault — rephrase, do not push.
    NOT_RESEARCHED = "conceded"  # honestly hasn't looked into it. A good, useful answer.
    DODGED = "dodged"          # genuinely changed the subject. Should be rare.

    # Legacy aliases so existing call sites keep working.
    VAGUE = "vague"
    CONCEDED = "conceded"


Archetype = Literal["seed_vc", "incubator_panel", "angel"]

# "quick" is a 6-question overview; "full" is the complete 8-area interview.
Depth = Literal["quick", "full"]

# The six areas that decide most about an early-stage business. Chosen for
# decisiveness, not coverage: why-now and founder-fit are interesting but rarely
# change the verdict on their own.
QUICK_AREAS: list["ProbeArea"] = []   # populated below, after ProbeArea exists

DEPTH_CONFIG: dict[str, dict] = {
    "quick": {"max_followups": 1, "max_turns": 13, "label": "Quick overview"},
    "full": {"max_followups": 2, "max_turns": 36, "label": "Full analysis"},
}

# Asked last in every archetype, after the fifteen areas about the business
# itself and before any of them is gone back to for more depth.
CHECKLIST_AREAS: list["ProbeArea"] = [
    ProbeArea.COMPANY_SETUP, ProbeArea.FUNDING, ProbeArea.NEXT_STEPS,
]

ARCHETYPES: dict[str, dict] = {
    "seed_vc": {
        "voice": "A seed investor doing diligence. Direct and efficient, but courteous. Asks for specifics without demanding them.",
        "max_followups": 2,
        "priority": [
            ProbeArea.PROBLEM_EVIDENCE, ProbeArea.CUSTOMER_SPECIFICITY,
            ProbeArea.FREE_SUBSTITUTE, ProbeArea.PRODUCT_STATE, ProbeArea.TRACTION,
            ProbeArea.BUSINESS_MODEL, ProbeArea.PRICING, ProbeArea.MARKET_SIZE,
            ProbeArea.GTM, ProbeArea.MOAT, ProbeArea.WHY_NOW,
            ProbeArea.TEAM, ProbeArea.EXECUTION, ProbeArea.FOUNDER_FIT, ProbeArea.LONG_TERM_VISION,
            *CHECKLIST_AREAS,
        ],
    },
    "incubator_panel": {
        "voice": "An incubator selection panel. Constructive and encouraging, focused on clarity of thinking.",
        "max_followups": 2,
        "priority": [
            ProbeArea.PROBLEM_EVIDENCE, ProbeArea.CUSTOMER_SPECIFICITY, ProbeArea.FOUNDER_FIT,
            ProbeArea.PRODUCT_STATE, ProbeArea.WHY_NOW, ProbeArea.FREE_SUBSTITUTE,
            ProbeArea.BUSINESS_MODEL, ProbeArea.PRICING, ProbeArea.GTM,
            ProbeArea.MARKET_SIZE, ProbeArea.TEAM, ProbeArea.EXECUTION, ProbeArea.LONG_TERM_VISION,
            ProbeArea.TRACTION, ProbeArea.MOAT,
            *CHECKLIST_AREAS,
        ],
    },
    "angel": {
        "voice": "An experienced angel investor. Warm and curious, interested in the founder and their reasoning.",
        "max_followups": 1,
        "priority": [
            ProbeArea.FOUNDER_FIT, ProbeArea.PROBLEM_EVIDENCE, ProbeArea.TEAM,
            ProbeArea.WHY_NOW, ProbeArea.CUSTOMER_SPECIFICITY, ProbeArea.PRODUCT_STATE,
            ProbeArea.LONG_TERM_VISION, ProbeArea.MOAT, ProbeArea.FREE_SUBSTITUTE,
            ProbeArea.TRACTION, ProbeArea.MARKET_SIZE, ProbeArea.BUSINESS_MODEL,
            ProbeArea.PRICING, ProbeArea.GTM, ProbeArea.EXECUTION,
            *CHECKLIST_AREAS,
        ],
    },
}


SPECULATIVE_AREAS = {ProbeArea.LONG_TERM_VISION, ProbeArea.MARKET_SIZE}

QUICK_AREAS = [
    ProbeArea.PROBLEM_EVIDENCE,
    ProbeArea.CUSTOMER_SPECIFICITY,
    ProbeArea.FREE_SUBSTITUTE,
    ProbeArea.TRACTION,
    ProbeArea.BUSINESS_MODEL,
    ProbeArea.MOAT,
]


class StartupProfile(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    oneLiner: str = Field(min_length=1, max_length=600)
    industry: str = Field(default="", max_length=120)
    stage: Literal["idea", "mvp", "revenue"] = "idea"
    targetCustomer: str = Field(default="", max_length=300)
    team: str = Field(default="", max_length=300)
    country: str = Field(default="", max_length=120)


class AreaState(BaseModel):
    area: ProbeArea
    label: str
    verdict: Optional[Verdict] = None
    probeCount: int = 0
    evidenceQuote: Optional[str] = None
    missing: Optional[str] = None
    """What we already know about this area, in a few words.

    Founders answer more than they were asked — someone describing their customer
    will often name their price in the same breath. Recording it here means the
    next question can build on it instead of asking for it again. The client
    holds this and sends it back, so the server stays stateless.
    """
    known: str = ""
    """True when we learned this from another answer rather than by asking."""
    volunteered: bool = False


class Turn(BaseModel):
    area: Optional[ProbeArea] = None
    question: str
    answer: Optional[str] = None
    verdict: Optional[Verdict] = None


class TermDef(BaseModel):
    term: str
    meaning: str
    example: str = ""


class Message(BaseModel):
    id: str
    role: Literal["ai", "founder"]
    text: str
    area: Optional[ProbeArea] = None
    isFollowUp: bool = False
    verdict: Optional[Verdict] = None
    missing: Optional[str] = None
    hint: Optional[str] = None
    """Plain-English definitions for any business words in this question."""
    terms: list[TermDef] = []
    """True when we are returning to fill a gap so the report can cover this area."""
    isGapFill: bool = False
    """Tappable answers, so nobody has to type a paragraph to make progress.

    These are categories, never invented specifics — an option that named a
    number would put a figure in the founder's mouth and the report quotes the
    transcript as their own words.
    """
    options: list[str] = []
    """True when more than one option can be tapped at once — the options describe
    things that can all be true together (kinds of evidence, channels). The client
    joins the tapped options into one answer. False when they are alternatives."""
    multiSelect: bool = False
    """True when this message answers a question the founder asked us.

    The client must NOT close the current turn on one of these: the founder asked
    for help, they did not answer, and the question they were asked still stands.
    """
    isHelp: bool = False


class EvaluatorOutput(BaseModel):
    verdict: Verdict
    missing: str = ""
    quote: str = ""
    followup: str = ""
    """The substance of what they said, in a few words, for the next question to
    build on. Not shown to the founder."""
    facts: str = ""
    """Other areas this answer already covered well enough not to ask about.
    Extracted in the same call as the verdict, so it costs no extra latency."""
    alsoCovered: list[ProbeArea] = []
    """True when they asked US something rather than answering.

    "What do you mean by that?" deserves a reply, not a silent reword. It is also
    not an answer, so it must never reach the transcript the report is built from.
    """
    isQuestion: bool = False


class OpenCommitment(BaseModel):
    """Something the founder said they would do, still unresolved."""
    id: str
    text: str


class StartRequest(BaseModel):
    profile: StartupProfile
    archetype: Archetype = "seed_vc"
    depth: Depth = "full"
    """Set for a returning founder, so the interview opens from what it already
    knows rather than from a blank sheet."""
    startupId: Optional[str] = None


class StartResponse(BaseModel):
    reply: Message
    checklist: list[AreaState]
    """Plain-English note of what the interview remembers, shown before the first
    question. Empty for a first-time founder."""
    remembered: str = ""
    """How many times they have been through this before."""
    sessionCount: int = 0
    """What they said they would do last time. The question no chatbot can ask."""
    openCommitments: list[OpenCommitment] = []


class TurnRequest(BaseModel):
    profile: StartupProfile
    archetype: Archetype = "seed_vc"
    depth: Depth = "full"
    checklist: list[AreaState]
    transcript: list[Turn] = []
    answer: str = Field(min_length=1)
    """How many times in a row they have asked us to explain this question.

    Explaining is good; explaining forever is a loop. After a few attempts we
    reword the question and move on, which is the honest admission that our
    wording is the problem.
    """
    helpCount: int = 0
    """True when the answer is only tapped options, with nothing typed.

    Options are category-level by design, so a tapped answer can never carry the
    specifics a follow-up asks for. Pressing again just re-asks a question the
    founder has already told us they cannot answer in more detail, so after one
    follow-up a tapped answer moves the interview on.
    """
    tapped: bool = False
    """The memory briefing, passed back by the client each turn.

    The server holds no session state, so the client carries this the same way it
    carries the transcript. It is the machine-readable version of what earlier
    sessions established.
    """
    remembered: str = ""


class TurnResponse(BaseModel):
    reply: Message
    checklist: list[AreaState]
    done: bool
    turnNumber: int
    """True once every area has something a report can be written from.

    The interview keeps going after this — it starts asking for the specifics
    that make a section worth reading — but the founder may stop here and get a
    complete report rather than being held captive.
    """
    canFinish: bool = False


Confidence = Literal["high", "medium", "low"]
Severity = Literal["critical", "high", "medium", "low"]
Tone = Literal["good", "caution", "risk"]


class CategoryScore(BaseModel):
    """A score is a classification against a fixed rubric, not an opinion.
    toNextLevel carries what the band above requires, so the number is a ladder
    rather than a verdict."""
    key: str
    label: str
    score: float = Field(ge=0, le=10, allow_inf_nan=False)
    reason: str = ""
    confidence: Confidence = "medium"
    detail: str = ""
    evidence: str = ""
    """What the next band up requires. Empty only at the top of the scale."""
    toNextLevel: str = ""
    """The rubric band this score was classified into, e.g. "3-4"."""
    band: str = ""


class ToneBlock(BaseModel):
    level: str = ""
    body: str = ""
    tone: Tone = "caution"


class Alternative(BaseModel):
    name: str
    body: str = ""
    tone: Tone = "caution"


class ProblemValidation(BaseModel):
    statement: str = ""
    urgency: ToneBlock = ToneBlock()
    frequency: ToneBlock = ToneBlock()
    alternatives: list[Alternative] = []
    evidenceStrength: ToneBlock = ToneBlock()
    recommendations: list[str] = []


class MarketCard(BaseModel):
    key: str
    label: str
    headline: str = ""
    body: str = ""
    tone: Tone = "caution"
    metric: str = ""


class Source(BaseModel):
    title: str = ""
    url: str = ""


class Competitor(BaseModel):
    name: str
    type: Literal["direct", "indirect", "substitute"] = "direct"
    position: str = ""
    strengths: str = ""
    weaknesses: str = ""
    differentiation: str = ""
    opportunity: str = ""
    threat: Severity = "medium"
    # --- richer competitive intelligence ---
    whatItDoes: str = ""
    targetCustomer: str = ""
    pricing: str = ""
    valueProp: str = ""
    sources: list[Source] = []
    """True only when at least one claim traces to a page we actually fetched.
    False means the model supplied this from general knowledge — the UI must
    say so rather than presenting it as researched fact."""
    verified: bool = False


class Priority(BaseModel):
    """Something one person can finish inside a week with no money."""
    rank: int = 1
    action: str = ""
    why: str = ""
    timeEstimate: str = ""
    """A checkable condition, so they know when it is actually done."""
    doneWhen: str = ""


class ValidationQuestion(BaseModel):
    """Asks what someone ALREADY does. "Would you use this?" gets a yes from
    everyone and teaches the founder nothing, so it is filtered out."""
    question: str
    whyAsk: str = ""
    whatWouldChangeYourMind: str = ""


class BiggestRisk(BaseModel):
    risk: str = ""
    whyFatal: str = ""
    """The observable result that would prove it fatal. Without this, a risk is
    just a worry."""
    killCondition: str = ""
    cheapestTest: str = ""


class PivotOption(BaseModel):
    """Never a verdict. A founder with no evidence yet should not be told to
    pivot; they should be told which result would mean they must."""
    rank: int = 1
    pivot: str = ""
    trigger: str = ""
    keeps: str = ""
    changes: str = ""
    difficulty: Literal["low", "medium", "high"] = "medium"


class RaiseMilestone(BaseModel):
    """What must be true before raising makes sense. Named distinctly from the
    investor-perspective Milestone, which is a different thing."""
    order: int = 1
    milestone: str = ""
    whyInvestorsCare: str = ""
    doneWhen: str = ""


class ApplicationTarget(BaseModel):
    """A TYPE of institution and what it published about its own criteria.

    Deliberately not individual investors: naming a person and characterising how
    they behave is a different product, and one with real legal exposure.
    """
    kind: Literal["incubator", "accelerator", "competition", "grant", "programme"] = "programme"
    whatKind: str = ""
    whatTheyLookFor: str = ""
    whenReady: str = ""


class DecisionPlan(BaseModel):
    """What to actually do. The other agents observe; this one decides."""
    oneThing: str = ""
    thisWeek: list[Priority] = []
    customerQuestions: list[ValidationQuestion] = []
    biggestRisk: BiggestRisk = BiggestRisk()
    pivots: list[PivotOption] = []
    """Whether a pivot is warranted yet, honestly."""
    pivotNote: str = ""
    milestones: list[RaiseMilestone] = []
    readyToRaise: Literal["not_yet", "nearly", "yes"] = "not_yet"
    # None preserves legacy reports; False means no valid assessment was returned.
    readinessAssessed: Optional[bool] = None
    raiseNote: str = ""
    applyTo: list[ApplicationTarget] = []


class MarketSignal(BaseModel):
    """One thing that actually happened in this space, with its source."""
    kind: Literal["funding", "acquisition", "launch", "shutdown", "regulation", "other"] = "other"
    headline: str
    who: str = ""
    """Only ever what the source states. Never estimated or converted."""
    amount: str = ""
    """Empty when the source gave none. An undated event is marked, not guessed."""
    date: str = ""
    soWhat: str = ""
    sources: list[Source] = []


class LiveIntelligence(BaseModel):
    """What is happening in this sector right now.

    searchedAt matters: "current" decays, and a founder reading this in three
    months needs to know when it was true.
    """
    researched: bool = False
    searchedAt: str = ""
    heat: Literal["quiet", "active", "crowded", "consolidating", "unknown"] = "unknown"
    summary: str = ""
    signals: list[MarketSignal] = []
    """Even-handed on purpose: the opportunity and the threat, both named."""
    whatThisMeans: str = ""
    nothingFoundOn: list[str] = []
    sources: list[Source] = []


class MarketFinding(BaseModel):
    """One thing the research actually established, with its source."""
    label: str
    claim: str
    """Shown only when a fetched page backs it. An invented market size is the
    first number a selection panel attacks."""
    figure: str = ""
    period: str = ""
    sources: list[Source] = []
    verified: bool = False


class MarketIntelligence(BaseModel):
    """Output of the market research agent."""
    researched: bool = False
    summary: str = ""
    """What the founder themselves estimated, in their own words."""
    founderEstimate: str = ""
    verdict: Literal["aligned", "founder_too_small", "founder_too_large",
                     "not_comparable", "no_estimate"] = "no_estimate"
    """How their number and the published ones compare, honestly about both."""
    gap: str = ""
    """The cheap thing they could count themselves to firm this up."""
    whatToCount: str = ""
    findings: list[MarketFinding] = []
    notFound: list[str] = []
    sources: list[Source] = []


class MarketGap(BaseModel):
    gap: str
    evidence: str = ""
    opportunity: str = ""
    confidence: Literal["observed", "inferred"] = "inferred"


class DifferentiationPlay(BaseModel):
    area: str
    marketDoesToday: str = ""
    yourOpportunity: str = ""
    howToDoIt: str = ""
    difficulty: Literal["low", "medium", "high"] = "medium"
    impact: Literal["high", "medium", "low"] = "medium"


class CompetitiveIntelligence(BaseModel):
    """Output of the competitor research pipeline."""
    researched: bool = False
    """False when no search provider was configured, so the UI can say the
    findings are unverified rather than implying they were researched."""
    summary: str = ""
    competitors: list[Competitor] = []
    gaps: list[MarketGap] = []
    differentiation: list[DifferentiationPlay] = []
    positioning: str = ""
    doNotCopy: list[str] = []
    sources: list[Source] = []


class CompetitivePosition(BaseModel):
    """Where this startup stands against the alternatives: what it does better,
    and what the alternatives do better today."""
    advantages: list[str] = []
    weaknesses: list[str] = []


class BusinessModelBlock(BaseModel):
    revenue: str = ""
    pricing: str = ""
    margins: str = ""
    scalability: str = ""
    recurring: str = ""
    risks: list[str] = []
    recommendations: list[str] = []


class Channel(BaseModel):
    name: str
    body: str = ""
    tone: Tone = "caution"


class GoToMarket(BaseModel):
    channels: list[Channel] = []
    acquisition: str = ""
    """How the product actually gets into the customer's hands."""
    distribution: str = ""
    sales: str = ""
    marketing: str = ""
    earlyAdopters: str = ""
    """Ways the plan to reach customers could fail."""
    marketingRisks: list[str] = []
    recommendations: list[str] = []


RiskCategory = Literal["business", "technical", "market", "execution"]


class Risk(BaseModel):
    id: str
    title: str
    severity: Severity = "medium"
    """Which kind of risk this is, so the report can group them. Reports saved
    before this field existed load as "business"."""
    category: RiskCategory = "business"
    description: str = ""
    whyItMatters: str = ""
    mitigation: str = ""


class Swot(BaseModel):
    strengths: list[str] = []
    weaknesses: list[str] = []
    opportunities: list[str] = []
    threats: list[str] = []


class Milestone(BaseModel):
    title: str
    body: str = ""
    timeframe: str = ""


class InvestorPerspective(BaseModel):
    wouldInvest: Literal["no", "not-yet", "yes"] = "not-yet"
    verdict: str = ""
    concerns: list[str] = []
    missingEvidence: list[str] = []
    milestones: list[Milestone] = []
    recommendation: str = ""


class InvestorQuestion(BaseModel):
    question: str
    why: str = ""
    goodAnswer: str = ""
    category: str = "General"


class RoadmapItem(BaseModel):
    id: str
    week: str = ""
    title: str = ""
    body: str = ""
    priority: Severity = "medium"
    impact: Literal["high", "medium", "low"] = "medium"
    difficulty: Literal["low", "medium", "high"] = "medium"
    owner: str = "Founder"


class ChecklistItem(BaseModel):
    id: str
    label: str
    group: str = "Now"


# yes         the founder's own words meet the bar, and the words are quoted
# no          the interview raised it and the bar was not met
# not_asked   the interview never raised it, so it is left out of the score
# not_checked the model call for it failed, so it is left out of the score
ScreeningAnswer = Literal["yes", "no", "not_asked", "not_checked"]


class ScreeningItem(BaseModel):
    """One yes/no question from the screening checklist, as it was answered.

    The question, the bar and the weight are copied in from screening.py, so a
    saved report still shows exactly what was asked after the checklist changes.
    """
    id: str
    area: str
    question: str
    countsAsYes: str = ""
    """Which published selection criteria or research the question comes from."""
    basedOn: str = ""
    weight: int = 1
    answer: ScreeningAnswer = "not_checked"
    """The weight when the answer is yes, otherwise 0. Set by Python."""
    points: int = 0
    """The founder's exact words behind a yes. A yes without them is not a yes."""
    proof: str = ""
    """For a no: what would turn it into a yes."""
    note: str = ""


class ScreeningArea(BaseModel):
    area: str
    earned: int = 0
    possible: int = 0


class Screening(BaseModel):
    """The screening checklist for one interview.

    The model answers each question yes or no and quotes the founder. Python
    checks the quote, decides what was never asked, and adds up the score. The
    model never sees or sets a number.
    """
    version: str = ""
    """False when nothing could be scored: an older report, or both model calls failed."""
    available: bool = False
    """earned / possible, out of 10."""
    score: float = 0.0
    earned: int = 0
    """The points of every question answered yes or no."""
    possible: int = 0
    """The points of every question on the checklist."""
    totalPossible: int = 0
    yes: int = 0
    no: int = 0
    notAsked: int = 0
    notChecked: int = 0
    areas: list[ScreeningArea] = []
    items: list[ScreeningItem] = []


class RejectionRisk(BaseModel):
    """One reason a selection panel is likely to turn the application down.

    Picked by a fixed rule in app/rejection.py; the wording comes from
    rejection_risk_table.json. The frontend is built against exactly these
    field names, so do not rename one.
    """
    rank: int
    checklist_item: str
    risk: str
    """The founder's exact words, or None. Never a paraphrase."""
    founder_quote: Optional[str] = None
    panel_question: str
    first_fix: str


class ExecutiveSummary(BaseModel):
    """The front page: top strengths, top weaknesses, the risks that could stop
    this succeeding, and the recommended actions in priority order."""
    strengths: list[str] = []
    weaknesses: list[str] = []
    risks: list[str] = []
    nextSteps: list[str] = []


class Report(BaseModel):
    id: str
    signature: Optional[str] = None
    profile: StartupProfile
    founder: str = ""
    createdAt: str
    overall: float = Field(ge=0, le=10, allow_inf_nan=False)
    headline: str = ""
    scores: list[CategoryScore] = []
    executive: ExecutiveSummary = ExecutiveSummary()
    problem: ProblemValidation = ProblemValidation()
    market: list[MarketCard] = []
    competitors: list[Competitor] = []
    competitive: CompetitiveIntelligence = CompetitiveIntelligence()
    competitivePosition: CompetitivePosition = CompetitivePosition()
    marketResearch: MarketIntelligence = MarketIntelligence()
    live: LiveIntelligence = LiveIntelligence()
    plan: DecisionPlan = DecisionPlan()
    businessModel: BusinessModelBlock = BusinessModelBlock()
    gtm: GoToMarket = GoToMarket()
    risks: list[Risk] = []
    swot: Swot = Swot()
    investor: InvestorPerspective = InvestorPerspective()
    questions: list[InvestorQuestion] = []
    roadmap: list[RoadmapItem] = []
    checklist: list[ChecklistItem] = []
    """The yes/no screening checklist. Not the action checklist above, and not
    the interview's own checklist of areas."""
    screening: Screening = Screening()
    """At most three, for the founder only. Empty on an older report, when
    SHOW_REJECTION_BLOCK is off, and on everything served to the investor side."""
    rejection_risks: list[RejectionRisk] = []
    """The version of rejection_risk_table.json the block above was made from.
    Stored with the report, so a later table edit never rewrites an old one."""
    rejection_table_version: Optional[int] = None


class ReportRequest(BaseModel):
    profile: StartupProfile
    transcript: list[Turn]
    checklist: list[AreaState] = []


class QuickScore(BaseModel):
    key: str
    label: str
    score: float = Field(ge=0, le=10, allow_inf_nan=False)
    note: str = ""


class QuickReport(BaseModel):
    id: str
    signature: Optional[str] = None
    profile: StartupProfile
    createdAt: str
    kind: Literal["quick"] = "quick"
    overall: float = Field(ge=0, le=10, allow_inf_nan=False)
    verdict: str = ""
    summary: str = ""
    scores: list[QuickScore] = []
    strengths: list[str] = []
    weaknesses: list[str] = []
    biggestRisk: str = ""
    riskWhy: str = ""
    nextStep: str = ""


class InvestorRequest(BaseModel):
    profile: StartupProfile
    report: Report
    history: list[Message] = []
    answer: Optional[str] = None


# ---------------- mock pitch session ----------------

PitchPhase = Literal["opening", "grilling", "closing", "done"]


class PitchTurnRequest(BaseModel):
    profile: StartupProfile
    report: Report
    history: list[Message] = []
    answer: Optional[str] = None
    phase: PitchPhase = "opening"
    asked: int = 0


class PitchTurnResponse(BaseModel):
    reply: Message
    phase: PitchPhase
    asked: int
    done: bool = False
    targetArea: str = ""


class PitchMoment(BaseModel):
    quote: str = ""
    issue: str = ""


class PitchDebrief(BaseModel):
    survived: bool = False
    score: float = 0.0
    verdict: str = ""
    handledWell: list[str] = []
    struggledWith: list[str] = []
    moments: list[PitchMoment] = []
    nextTime: list[str] = []


class PitchDebriefRequest(BaseModel):
    profile: StartupProfile
    report: Report
    history: list[Message] = []
