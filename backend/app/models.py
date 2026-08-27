from enum import Enum
from typing import Literal, Optional
from pydantic import BaseModel, Field


class ProbeArea(str, Enum):
    PROBLEM_EVIDENCE = "problem_evidence"
    CUSTOMER_SPECIFICITY = "customer_specificity"
    WHY_NOW = "why_now"
    FREE_SUBSTITUTE = "free_substitute"
    TRACTION = "traction"
    BUSINESS_MODEL = "business_model"
    MOAT = "moat"
    FOUNDER_FIT = "founder_fit"


AREA_LABELS: dict[ProbeArea, str] = {
    ProbeArea.PROBLEM_EVIDENCE: "Problem evidence",
    ProbeArea.CUSTOMER_SPECIFICITY: "Customer",
    ProbeArea.WHY_NOW: "Why now",
    ProbeArea.FREE_SUBSTITUTE: "Free substitute",
    ProbeArea.TRACTION: "Traction",
    ProbeArea.BUSINESS_MODEL: "Business model",
    ProbeArea.MOAT: "Moat",
    ProbeArea.FOUNDER_FIT: "Founder fit",
}

AREA_INTENT: dict[ProbeArea, str] = {
    ProbeArea.PROBLEM_EVIDENCE: "whether the problem was observed in the real world or merely assumed",
    ProbeArea.CUSTOMER_SPECIFICITY: "whether they can name one specific person, not a demographic",
    ProbeArea.WHY_NOW: "what changed in the world that makes this possible or necessary now",
    ProbeArea.FREE_SUBSTITUTE: "why someone would not just use a free tool or do nothing",
    ProbeArea.TRACTION: "real numbers of users, revenue or repeated usage — not adjectives",
    ProbeArea.BUSINESS_MODEL: "who pays, how much, how often, and whether margin survives",
    ProbeArea.MOAT: "what stops a competitor copying this next week",
    ProbeArea.FOUNDER_FIT: "why this founder specifically, and what they know that others do not",
}


class Verdict(str, Enum):
    ANSWERED = "answered"
    VAGUE = "vague"
    DODGED = "dodged"
    CONCEDED = "conceded"


Archetype = Literal["seed_vc", "incubator_panel", "angel"]

ARCHETYPES: dict[str, dict] = {
    "seed_vc": {
        "voice": "A blunt seed-stage VC. Short sentences. Wants numbers, not adjectives. Interrupts hedging.",
        "max_followups": 2,
        "priority": [
            ProbeArea.PROBLEM_EVIDENCE, ProbeArea.FREE_SUBSTITUTE, ProbeArea.TRACTION,
            ProbeArea.CUSTOMER_SPECIFICITY, ProbeArea.BUSINESS_MODEL, ProbeArea.MOAT,
            ProbeArea.WHY_NOW, ProbeArea.FOUNDER_FIT,
        ],
    },
    "incubator_panel": {
        "voice": "An incubator selection panel. Constructive but rigorous. Focused on team quality and clarity of thinking.",
        "max_followups": 2,
        "priority": [
            ProbeArea.PROBLEM_EVIDENCE, ProbeArea.CUSTOMER_SPECIFICITY, ProbeArea.FOUNDER_FIT,
            ProbeArea.WHY_NOW, ProbeArea.FREE_SUBSTITUTE, ProbeArea.BUSINESS_MODEL,
            ProbeArea.TRACTION, ProbeArea.MOAT,
        ],
    },
    "angel": {
        "voice": "An experienced angel investor. Warm but probing. Cares most about the founder and long-term conviction.",
        "max_followups": 1,
        "priority": [
            ProbeArea.FOUNDER_FIT, ProbeArea.PROBLEM_EVIDENCE, ProbeArea.WHY_NOW,
            ProbeArea.CUSTOMER_SPECIFICITY, ProbeArea.MOAT, ProbeArea.FREE_SUBSTITUTE,
            ProbeArea.TRACTION, ProbeArea.BUSINESS_MODEL,
        ],
    },
}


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


class Turn(BaseModel):
    area: Optional[ProbeArea] = None
    question: str
    answer: Optional[str] = None
    verdict: Optional[Verdict] = None


class Message(BaseModel):
    id: str
    role: Literal["ai", "founder"]
    text: str
    area: Optional[ProbeArea] = None
    isFollowUp: bool = False
    verdict: Optional[Verdict] = None
    missing: Optional[str] = None


class EvaluatorOutput(BaseModel):
    verdict: Verdict
    missing: str = ""
    quote: str = ""
    followup: str = ""


class StartRequest(BaseModel):
    profile: StartupProfile
    archetype: Archetype = "seed_vc"


class StartResponse(BaseModel):
    reply: Message
    checklist: list[AreaState]


class TurnRequest(BaseModel):
    profile: StartupProfile
    archetype: Archetype = "seed_vc"
    checklist: list[AreaState]
    transcript: list[Turn] = []
    answer: str = Field(min_length=1)


class TurnResponse(BaseModel):
    reply: Message
    checklist: list[AreaState]
    done: bool
    turnNumber: int


Confidence = Literal["high", "medium", "low"]
Severity = Literal["critical", "high", "medium", "low"]
Tone = Literal["good", "caution", "risk"]


class CategoryScore(BaseModel):
    key: str
    label: str
    score: float
    reason: str = ""
    confidence: Confidence = "medium"
    detail: str = ""
    evidence: str = ""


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


class Competitor(BaseModel):
    name: str
    type: Literal["direct", "indirect", "substitute"] = "direct"
    position: str = ""
    strengths: str = ""
    weaknesses: str = ""
    differentiation: str = ""
    opportunity: str = ""
    threat: Severity = "medium"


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
    sales: str = ""
    marketing: str = ""
    earlyAdopters: str = ""
    recommendations: list[str] = []


class Risk(BaseModel):
    id: str
    title: str
    severity: Severity = "medium"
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


class ExecutiveSummary(BaseModel):
    strengths: list[str] = []
    risks: list[str] = []
    nextSteps: list[str] = []


class Report(BaseModel):
    id: str
    profile: StartupProfile
    founder: str = ""
    createdAt: str
    overall: float
    headline: str = ""
    scores: list[CategoryScore] = []
    executive: ExecutiveSummary = ExecutiveSummary()
    problem: ProblemValidation = ProblemValidation()
    market: list[MarketCard] = []
    competitors: list[Competitor] = []
    businessModel: BusinessModelBlock = BusinessModelBlock()
    gtm: GoToMarket = GoToMarket()
    risks: list[Risk] = []
    swot: Swot = Swot()
    investor: InvestorPerspective = InvestorPerspective()
    questions: list[InvestorQuestion] = []
    roadmap: list[RoadmapItem] = []
    checklist: list[ChecklistItem] = []


class ReportRequest(BaseModel):
    profile: StartupProfile
    transcript: list[Turn]
    checklist: list[AreaState] = []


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
