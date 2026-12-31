"""
The screening checklist: yes/no questions, answered from the founder's own words.

Why this exists: a score out of 10 that a model picks is an opinion. A reviewer
cannot check it, and nothing guarantees the same answers earn the same number.
Here the model does one narrow job per question: answer yes or no, and copy the
founder's exact words that prove a yes. Everything else is Python:

  - a yes with no verbatim quote behind it becomes a no
  - a question the interview never raised is left out of the score, not held
    against the founder
  - the points, the score and the weights are fixed here; the model never sees
    a number and cannot set one

Same thesis as the interview and the rubric: the model classifies, Python decides.

What this is NOT: a prediction of success. Most questions come from what
incubators and investors publish about how they select; a few rest on research
into what happened to startups afterwards. The weights are a first draft, to be
changed after people who select startups have reviewed them. The score says how
much of the checklist is evidenced, and nothing more.

The checklist and the pure functions below need no network. Only build() calls
the model.
"""
import asyncio
import logging
from dataclasses import dataclass
from typing import Iterable, Optional

from .model_client import complete_json
from .models import (
    ProbeArea, Screening, ScreeningArea, ScreeningItem, StartupProfile, Turn,
)
from .verify import strip_unsupported_claims, transcript_text, verify_quote

log = logging.getLogger("aiventra.screening")

# Bump when a question, a bar or a weight changes, so scores from different
# versions of the checklist are never compared as if they were the same thing.
VERSION = "v1"

# A proof longer than this is cut at a word boundary. A prefix of a verbatim
# quote is still verbatim.
MAX_PROOF_CHARS = 300
# "Yes" on its own appears in almost every transcript, so it proves nothing.
MIN_PROOF_WORDS = 2

P = ProbeArea


@dataclass(frozen=True)
class Item:
    id: str
    area: str
    question: str
    counts_as_yes: str
    weight: int
    based_on: str
    """The interview areas whose question would bring this up. If the founder was
    not asked about any of them in this run, a no here is "not asked" unless
    they volunteered it."""
    asked_in: tuple[ProbeArea, ...] = ()
    """The onboarding field that can answer it on its own, when the founder
    filled it in: oneLiner, targetCustomer or team."""
    profile_field: str = ""


CHECKLIST: list[Item] = [
    # ---- Need ----
    Item("N1", "Need", "Does the founder name one specific type of customer who has this problem?",
         "Names a group narrow enough to go and find. “Everyone” or “all businesses” is a no.",
         2, "Startup India Seed Fund (need); E-Cell IIT Madras (problem and solution)",
         (P.CUSTOMER_SPECIFICITY,), profile_field="targetCustomer"),
    Item("N2", "Need", "Has the founder talked to at least 10 possible customers about the problem?",
         "Gives a count of 10 or more and describes at least one real conversation.",
         3, "CB Insights (no market need); NSRCEL (proof of work)",
         (P.PROBLEM_EVIDENCE,)),
    Item("N3", "Need", "Does the founder say what customers do today to handle the problem?",
         "Names a workaround, tool or competitor that customers use now.",
         2, "Startup India Seed Fund (market gap); E-Cell IIT Madras (competition)",
         (P.FREE_SUBSTITUTE,)),
    Item("N4", "Need", "Is there proof the problem costs customers money or time?",
         "States what customers spend on it today (money, hours or staff), from a customer's "
         "words or a named source.",
         2, "Startup India Seed Fund (real-world problem); CB Insights (no market need)",
         (P.PROBLEM_EVIDENCE, P.FREE_SUBSTITUTE)),

    # ---- Traction ----
    Item("T1", "Traction", "Is there a working product or prototype that someone outside the team has used?",
         "Describes real use by a person who is not on the team. A design or a deck alone is a no.",
         3, "IIT Madras Incubation Cell (early proof of concept); NSRCEL (proof of work); "
            "Y Combinator (speed to launch)",
         (P.PRODUCT_STATE, P.TRACTION)),
    Item("T2", "Traction", "Has any customer paid, or signed a pilot or letter of intent?",
         "Names at least one payment, signed pilot or written intent.",
         3, "NSRCEL (paying customers first); IIT Madras Incubation Cell (pilots and early "
            "revenue); E-Cell IIT Madras (traction)",
         (P.TRACTION, P.BUSINESS_MODEL)),
    Item("T3", "Traction", "Has any user come back and used it again?",
         "Gives at least one example of repeat use or a renewal.",
         3, "CB Insights (poor product-market fit); E-Cell IIT Madras (momentum and traction)",
         (P.TRACTION,)),
    Item("T4", "Traction", "Can the founder give their main numbers and say where each comes from?",
         "States users, revenue or growth and how each was measured. A number with no source is a no.",
         2, "Shark Tank India (Vineeta Singh on founders' numbers); E-Cell IIT Madras "
            "(business model and finance)",
         (P.TRACTION,)),
    Item("T5", "Traction", "Has the team worked on this for 3 months or more with something to show?",
         "Gives a start date at least 3 months back and work done since.",
         1, "NSRCEL (a venture tested over time, not a recent idea)",
         (P.EXECUTION,)),

    # ---- Solution ----
    Item("S1", "Solution", "Can the founder say what the product does in one or two plain sentences?",
         "A stranger could repeat it back. No buzzwords are needed to understand it.",
         1, "Y Combinator (clear, plain applications)",
         (P.PRODUCT_STATE,), profile_field="oneLiner"),
    Item("S2", "Solution", "Does the founder say exactly how it differs from what already exists?",
         "Names a specific difference against a named alternative. “Better” or “AI-powered” alone is a no.",
         2, "Startup India Seed Fund (novelty); NSRCEL (unique value)",
         (P.MOAT, P.FREE_SUBSTITUTE)),
    Item("S3", "Solution", "Is there something hard to copy?",
         "Own technology, a filed patent, data others cannot get, or an exclusive partner.",
         2, "Startup India Seed Fund (IP); NIT Rourkela and STPI (IP potential); "
            "IIT Madras Incubation Cell (deep tech)",
         (P.MOAT,)),
    Item("S4", "Solution", "Is the main technical claim already shown to work?",
         "A test, demo or result exists today. A plan to prove it later is a no.",
         2, "Startup India Seed Fund (feasibility of technical claims); IITM Bioincubator "
            "(technical merit)",
         (P.PRODUCT_STATE,)),
    Item("S5", "Solution", "Is there a roadmap with next steps and dates?",
         "Lists at least two next milestones with target dates.",
         1, "Startup India Seed Fund (roadmap for product development)",
         (P.NEXT_STEPS,)),

    # ---- Market ----
    Item("M1", "Market", "Does the founder name at least two real competitors or substitutes?",
         "Names two by name. “No competition” is a no.",
         2, "E-Cell IIT Madras (competition); CB Insights (outcompeted)",
         (P.FREE_SUBSTITUTE,)),
    Item("M2", "Market", "Does the founder give a market size with a source or a calculation?",
         "Gives a figure plus where it came from or how it was worked out.",
         1, "Startup India Seed Fund (market size); E-Cell IIT Madras (market opportunity)",
         (P.MARKET_SIZE,)),
    Item("M3", "Market", "Does the founder explain why now is the right time?",
         "Points to a recent change in technology, rules, cost or customer habits.",
         1, "NIT Rourkela (timeliness); CB Insights (bad timing)",
         (P.WHY_NOW,)),
    Item("M4", "Market", "Does the founder explain how the business grows beyond its first customers?",
         "Describes the next customer group, city or channel and how they will reach it.",
         1, "SINE IIT Bombay and STPI (scalability)",
         (P.GTM,)),

    # ---- Business ----
    Item("B1", "Business", "Does the founder say who pays and how much?",
         "Names the payer and a price or price range.",
         2, "E-Cell IIT Madras (business model); VIT-TBI (commercial viability)",
         (P.BUSINESS_MODEL, P.PRICING)),
    Item("B2", "Business", "Does the founder know what it costs to serve one customer?",
         "States the cost per customer and whether the price covers it.",
         2, "CB Insights (unsustainable unit economics)",
         (P.PRICING,)),
    Item("B3", "Business", "Does the founder know how many months of money are left?",
         "States months of runway, or monthly spend and cash in hand.",
         2, "CB Insights (ran out of cash); IIT Madras Incubation Cell; IITM Bioincubator (initial fund)",
         (P.FUNDING,)),
    Item("B4", "Business", "Is there a clear plan for how new funding would be spent?",
         "Lists the main uses of the money and rough amounts.",
         1, "Startup India Seed Fund (fund utilisation plan)",
         (P.FUNDING,)),

    # ---- Team ----
    Item("F1", "Team", "Is there more than one founder?",
         "Two or more people with founder roles.",
         1, "Y Combinator (solo founders have a harder time)",
         (P.TEAM,), profile_field="team"),
    Item("F2", "Team", "Do the founders have clearly different roles?",
         "Each founder's job is named and they do not fully overlap, for example one builds and one sells.",
         2, "NSRCEL (role differentiation); IIT Madras Incubation Cell (technical plus business skills)",
         (P.TEAM,)),
    Item("F3", "Team", "Can the team build the core product itself?",
         "Someone on the founding team builds it. A fully outsourced core is a no.",
         2, "Y Combinator (ability to build on the founding team); Startup India Seed Fund "
            "(technical expertise)",
         (P.TEAM, P.PRODUCT_STATE)),
    Item("F4", "Team", "Has at least one founder worked or studied in this industry?",
         "Names a job, project or course of study in the same field.",
         2, "Azoulay et al. (industry experience linked to success); Gompers et al. "
            "(investors prize industry experience)",
         (P.FOUNDER_FIT,)),
    Item("F5", "Team", "Is at least one founder working on this full time?",
         "States who is full time.",
         2, "VIT-TBI (full-time commitment); IIT Madras Incubation Cell (founder commitment)",
         (P.COMPANY_SETUP,)),
    Item("F6", "Team", "Have the founders agreed the ownership split in writing?",
         "A signed founders' agreement or a written split exists.",
         1, "NSRCEL (equity split); NIT Hamirpur (founders' agreement)",
         (P.COMPANY_SETUP,)),
    Item("F7", "Team", "Has a founder finished and launched something before?",
         "Names a past product, project or business that reached real users.",
         1, "Y Combinator (what founders have already done); Gompers et al. (ability)",
         (P.EXECUTION, P.FOUNDER_FIT)),
    Item("F8", "Team", "Does the team have a mentor or advisor with relevant experience?",
         "Names the person and what they have helped with.",
         1, "NSRCEL (advisors and mentors); CB Insights (no network or advisors)",
         (P.COMPANY_SETUP,)),

    # ---- Readiness ----
    Item("R1", "Readiness", "Has the founder changed something because of customer or mentor feedback?",
         "Gives one concrete example of the feedback and what changed.",
         2, "NSRCEL (keen to learn and adapt); IIT Madras Incubation Cell (takes inputs from the ecosystem)",
         (P.NEXT_STEPS,)),
    Item("R2", "Readiness", "Can the founder name the biggest risk to the startup?",
         "Names one specific risk and what they are doing about it.",
         1, "STPI (risk analysis); IIT Madras Incubation Cell (understands how hard it will be)",
         (P.NEXT_STEPS,)),
    Item("R3", "Readiness", "Does the founder say what they want from the incubator?",
         "Names specific help: a lab, a kind of mentor, customers or funding.",
         1, "NSRCEL (clear on what they want); IIT Madras Incubation Cell (whether the "
            "ecosystem can add value)",
         (P.FUNDING,)),

    # ---- Impact ----
    Item("I1", "Impact", "Does the startup address a problem that matters to society, the economy or the country?",
         "Says who benefits beyond the paying customer, and how.",
         1, "Startup India Seed Fund (potential impact); SINE IIT Bombay",
         (P.LONG_TERM_VISION,)),
    Item("I2", "Impact", "Is the company registered, or will it be within 3 months?",
         "Registered already, or gives a date within 3 months.",
         1, "NIT Hamirpur incubation policy",
         (P.COMPANY_SETUP,)),
]

BY_ID: dict[str, Item] = {i.id: i for i in CHECKLIST}

# Display order, derived from the list so the two can never drift apart.
AREAS: list[str] = list(dict.fromkeys(i.area for i in CHECKLIST))

# Two calls rather than one. A reply cut off part-way through a long list is
# unreadable JSON, and one call would lose every answer with it.
GROUPS: list[tuple[str, ...]] = [
    ("Need", "Traction", "Solution", "Market"),
    ("Business", "Team", "Readiness", "Impact"),
]


def total_points() -> int:
    return sum(i.weight for i in CHECKLIST)


# ---------------------------------------------------------------- pure

def said_text(profile: StartupProfile, transcript: Iterable[Turn]) -> str:
    """Everything the founder typed or tapped: their answers, and what they wrote
    about the startup at onboarding. The interviewer's questions are left out on
    purpose, so the AI's own wording can never prove the AI's own answer."""
    parts = [profile.oneLiner, profile.targetCustomer, profile.team, transcript_text(transcript)]
    return " ".join(p for p in parts if p)


def asked_areas(transcript: Iterable[Turn]) -> set[ProbeArea]:
    """The areas the founder actually answered a question on."""
    return {t.area for t in transcript if t.area is not None and (t.answer or "").strip()}


def _trim(quote: str) -> str:
    if len(quote) <= MAX_PROOF_CHARS:
        return quote
    cut = quote[:MAX_PROOF_CHARS]
    return cut[:cut.rfind(" ")] if " " in cut else cut


def _was_raised(item: Item, asked: set[ProbeArea], profile: StartupProfile) -> bool:
    if item.profile_field and str(getattr(profile, item.profile_field, "") or "").strip():
        return True
    return any(a in asked for a in item.asked_in)


def score(raw: dict[str, dict], profile: StartupProfile, transcript: list[Turn],
          checked: Optional[set[str]] = None) -> Screening:
    """Turn the model's yes/no answers into a scored checklist.

    raw:     {item id: {"answer": "yes"|"no", "quote": "...", "missing": "..."}}
    checked: the ids whose model call came back. None means all of them.

    Nothing the model says about a number reaches the output: the answer is
    accepted only as yes or no, a yes only with a verbatim quote, and the points
    are the fixed weight.
    """
    said = said_text(profile, transcript)
    asked = asked_areas(transcript)
    checked = set(BY_ID) if checked is None else checked

    items: list[ScreeningItem] = []
    for it in CHECKLIST:
        base = dict(id=it.id, area=it.area, question=it.question,
                    countsAsYes=it.counts_as_yes, basedOn=it.based_on, weight=it.weight)
        r = raw.get(it.id)
        if it.id not in checked or not isinstance(r, dict):
            items.append(ScreeningItem(**base, answer="not_checked"))
            continue

        said_yes = str(r.get("answer", "")).strip().lower() == "yes"
        proof = verify_quote(str(r.get("quote") or ""), said) or ""
        if len(proof.split()) < MIN_PROOF_WORDS:
            proof = ""

        if said_yes and proof:
            items.append(ScreeningItem(**base, answer="yes", points=it.weight, proof=_trim(proof)))
            continue

        if not _was_raised(it, asked, profile):
            items.append(ScreeningItem(**base, answer="not_asked"))
            continue

        note = strip_unsupported_claims(" ".join(str(r.get("missing") or "").split()), said)[:160]
        if said_yes:
            # The model said yes and could not point at the words. Fail toward
            # the harder answer, and say why.
            note = "Nothing in your own words backs this yet."
        items.append(ScreeningItem(**base, answer="no", note=note))

    return _total(items)


def _total(items: list[ScreeningItem]) -> Screening:
    counted = [i for i in items if i.answer in ("yes", "no")]
    earned = sum(i.points for i in counted)
    possible = sum(i.weight for i in counted)
    areas = []
    for name in AREAS:
        mine = [i for i in counted if i.area == name]
        areas.append(ScreeningArea(area=name, earned=sum(i.points for i in mine),
                                   possible=sum(i.weight for i in mine)))
    count = lambda a: sum(1 for i in items if i.answer == a)
    return Screening(
        version=VERSION,
        available=bool(counted),
        score=round(earned / possible * 10, 1) if possible else 0.0,
        earned=earned, possible=possible, totalPossible=total_points(),
        yes=count("yes"), no=count("no"),
        notAsked=count("not_asked"), notChecked=count("not_checked"),
        areas=areas, items=items,
    )


# ---------------------------------------------------------------- the model call

SYSTEM = """You are checking a founder's interview against a fixed checklist.

For each checklist question, answer "yes" or "no". Nothing else.

- "yes" only when the founder's own words meet the bar written under the question. Then copy
  the words that prove it into "quote".
- "no" when the bar is not met, when it never came up, or when they only claimed it in general
  terms. Never guess upward. When in doubt, the answer is no.

The "quote" MUST be copied character-for-character from the FOUNDER'S WORDS: one continuous
passage, at most 40 words. Never paraphrase, never join two passages, never quote the
interviewer's question. A yes with no exact quote is thrown away.

For a "no", say in "missing" what would turn it into a yes, in at most 14 words. Do not put
any number in "missing".

You do not score anything. Do not output numbers, weights or totals.

Output ONLY a JSON object, no prose and no code fences:
{"items":[{"id":"<the question id>","answer":"yes|no","quote":"<exact words, empty for no>","missing":"<empty for yes>"}]}
Include every question id you were given, exactly once."""


def _questions_block(items: list[Item]) -> str:
    return "\n".join(f"{i.id}. {i.question}\n   Bar for yes: {i.counts_as_yes}" for i in items)


def _founder_block(profile: StartupProfile, transcript: list[Turn]) -> str:
    lines = [
        "WHAT THE FOUNDER WROTE ABOUT THE STARTUP:",
        f"What it does: {profile.oneLiner}",
        f"Who it is for: {profile.targetCustomer or '(not given)'}",
        f"Team: {profile.team or '(not given)'}",
        "",
        "INTERVIEW (Q is the interviewer, A is the founder; only A can be quoted):",
    ]
    for t in transcript:
        lines.append(f"Q: {t.question}")
        lines.append(f"A: {t.answer or '(no answer)'}")
    return "\n".join(lines)


# The same instructions, plus two more fields on a "no": whether the founder got
# part of the way, and their closest words. Only the rejection risks read them
# (app/rejection.py), so this prompt is used only when that block is switched
# on. With the switch off the model is sent exactly what it was sent before.
_MISSING_RULE = """For a "no", say in "missing" what would turn it into a yes, in at most 14 words. Do not put
any number in "missing"."""
_OUTPUT_FIELDS = '"quote":"<exact words, empty for no>","missing":"<empty for yes>"'

SYSTEM_MARKED = SYSTEM.replace(_MISSING_RULE, _MISSING_RULE + """

For a "no", also fill in two more fields:
- "partly": true when the founder's own words go some of the way to the bar and stop short
  of it, for example a few customer conversations where the bar asks for more. false when
  they said nothing that counts toward it, or made only a general claim.
- "quote": the founder's words that come closest to the question, copied by the same rule
  as above. Leave it empty when they said nothing about it.""").replace(
    _OUTPUT_FIELDS, '"quote":"<exact words, or empty>","missing":"<empty for yes>","partly":true|false')

# The marked reply carries a quote on most rows, so it is longer.
MAX_TOKENS = 2600
MAX_TOKENS_MARKED = 4200


async def _ask(items: list[Item], founder: str, marked: bool = False) -> dict[str, dict]:
    """One group of questions. Returns {} on any failure; the caller marks those
    questions "not checked" rather than guessing."""
    prompt = f"""{founder}

CHECKLIST QUESTIONS:
{_questions_block(items)}

Answer every question above."""
    try:
        data = await complete_json(
            prompt, system=SYSTEM_MARKED if marked else SYSTEM,
            max_tokens=MAX_TOKENS_MARKED if marked else MAX_TOKENS, temperature=0.0) or {}
    except Exception as e:
        log.warning("screening call failed: %s", e)
        return {}

    wanted = {i.id for i in items}
    out: dict[str, dict] = {}
    for row in data.get("items") or []:
        if not isinstance(row, dict):
            continue
        key = str(row.get("id", "")).strip().upper()
        # Unknown ids are dropped, and the first answer for an id wins.
        if key in wanted and key not in out:
            out[key] = row
    return out


async def _answers(profile: StartupProfile, transcript: list[Turn],
                   marked: bool = False) -> dict[str, dict]:
    founder = _founder_block(profile, transcript)
    groups = [[i for i in CHECKLIST if i.area in names] for names in GROUPS]
    answers = await asyncio.gather(*(_ask(g, founder, marked) for g in groups))
    raw: dict[str, dict] = {}
    for a in answers:
        raw.update(a)
    return raw


async def build(profile: StartupProfile, transcript: list[Turn]) -> Screening:
    raw = await _answers(profile, transcript)
    return score(raw, profile, transcript, checked=set(raw))


# ---------------------------------------------------------------- marks

def marks(raw: dict[str, dict], result: Screening, said: str) -> list[dict]:
    """One mark per checklist item that was scored: yes, partly or no, with the
    founder's words. This is what the rejection risks are picked from.

    result: the scored checklist. Its yes and no are final and are not reopened.
    said:   the founder's answers, as one string.

    An item that was never asked or never checked gets no mark, so it can never
    become a risk. "partly" is the model's call only when its quote is an exact
    piece of what the founder said; without that it stays a no, the same way a
    yes without proof does.
    """
    out: list[dict] = []
    for item in result.items:
        if item.answer == "yes":
            out.append({"checklist_item": item.id, "mark": "yes", "quote": item.proof or None})
            continue
        if item.answer != "no":
            continue
        r = raw.get(item.id) if isinstance(raw.get(item.id), dict) else {}
        quote = r.get("quote")
        quote = quote if isinstance(quote, str) and quote.strip() and quote in said else None
        model_said_no = str(r.get("answer", "")).strip().lower() == "no"
        partly = model_said_no and quote is not None and r.get("partly") in (True, "true", "True")
        out.append({"checklist_item": item.id, "mark": "partly" if partly else "no", "quote": quote})
    return out


async def build_marked(profile: StartupProfile,
                       transcript: list[Turn]) -> tuple[Screening, list[dict]]:
    """build(), plus the marks. Still two model calls, the same two."""
    raw = await _answers(profile, transcript, marked=True)
    result = score(raw, profile, transcript, checked=set(raw))
    return result, marks(raw, result, transcript_text(transcript))
