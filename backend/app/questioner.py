"""Writes the next question in the archetype's voice. Phrasing only — the engine
has already decided which area to ask about and whether this is a follow-up."""
import logging

from typing import NamedTuple, Optional

from .models import AREA_INTENT, ARCHETYPES, ProbeArea, StartupProfile, Turn
from .model_client import NoAPIKey, complete_json


class Ask(NamedTuple):
    """A question plus the answers a founder can tap instead of typing.

    `multi` is True when several options could all be true for this founder at
    once (kinds of evidence, channels, reasons), so the client lets them tap more
    than one. False when the options are alternatives (stage, team size).
    """
    question: str
    options: list[str]
    multi: bool = False
    """Overrides the area's standing hint when this question asks something
    different from what that hint describes. Empty means use the area's."""
    hint: str = ""


PROBLEM_FIRST_HINT = (
    "Pick the ones closest to your problem, or describe it in your own words. "
    "The next question asks how you know it is real."
)

log = logging.getLogger("aiventra.questioner")

FALLBACK: dict[ProbeArea, str] = {
    ProbeArea.PROBLEM_EVIDENCE:
        "What problem does your product solve, and have you spoken to anyone who has it?",
    ProbeArea.CUSTOMER_SPECIFICITY:
        "Who is your product for? A specific description is more useful than a broad category.",
    ProbeArea.WHY_NOW:
        "Why is now a good time to build this? Something may have changed recently that makes it possible or needed.",
    ProbeArea.FREE_SUBSTITUTE:
        "If your product did not exist, what would your target customers most likely do instead?",
    ProbeArea.PRODUCT_STATE:
        "What works today? Only the parts that actually run \u2014 not what you are planning to add.",
    ProbeArea.MARKET_SIZE:
        "Roughly how many people or organisations do you think have this problem, and how did you arrive at that?",
    ProbeArea.GTM:
        "How would you reach your first customers? It helps to know which single route you would start with.",
    ProbeArea.PRICING:
        "What would you charge, and how did you arrive at that figure?",
    ProbeArea.TEAM:
        "Who is building this with you, and which skills are you missing right now?",
    ProbeArea.EXECUTION:
        "What is the last thing you finished and shipped for this, and roughly how long did it take?",
    ProbeArea.TRACTION:
        "If you have measured any early results so far, what numbers do you have?",
    ProbeArea.BUSINESS_MODEL:
        "How would the product make money? It helps to know who pays, roughly how much, and how often.",
    ProbeArea.MOAT:
        "If a competitor set out to build the same thing, what would make it hard for them to match you?",
    ProbeArea.LONG_TERM_VISION:
        "Looking ahead 5\u201310 years, what change would you like your company to create in the industry you're building for?",
    ProbeArea.FOUNDER_FIT:
        "What is your background with this problem, and what do you understand about it that someone new might not?",
    ProbeArea.COMPANY_SETUP:
        "Which of these are true today: someone works on this full time, the company is registered, "
        "the ownership split is agreed in writing, or you have a mentor or advisor? Pick any that fit.",
    ProbeArea.FUNDING:
        "How many months can you keep going on the money you have now, what would you spend new "
        "funding on, and what help would you want most from an incubator?",
    ProbeArea.NEXT_STEPS:
        "What are your next two milestones and when do you expect to reach them, what is the biggest "
        "risk to getting there, and what is one thing you have changed because of feedback?",
}

# Areas whose FIRST question is the written one above, with no model call.
#
# Everywhere else the model writes the question, because a question about this
# founder's customers should not be one you could ask any startup. These three
# are different: each exists to raise several fixed points the screening
# checklist needs, and a model asked for one 12-30 word question picks one point
# and drops the rest. Written, every point is asked every time. Follow-ups on
# them are still written by the model, against what the founder actually said.
WRITTEN_FIRST: frozenset[ProbeArea] = frozenset({
    ProbeArea.COMPANY_SETUP, ProbeArea.FUNDING, ProbeArea.NEXT_STEPS,
})


# A real question, asked properly, is a sentence. Anything shorter than this is a
# label or a fragment, not something a person can answer.
MIN_WORDS = 6

# Models like to prefix a line with the topic when the prompt is full of
# "LABEL: value" lines. Taking the first line blindly turned those prefixes into
# one-word questions like "Traction" or "Status".
_PREFIXES = ("question:", "q:", "next question:", "follow-up:", "followup:")


def _clean(text: str) -> str:
    """Pull the actual question out of whatever the model returned.

    Prefers the first line that is really a question. Returns "" when nothing
    usable came back, so the caller falls back to a written question rather than
    showing the founder a fragment.
    """
    lines = [ln.strip().strip('"').strip() for ln in (text or "").splitlines()]
    lines = [ln for ln in lines if ln]

    candidates = []
    for ln in lines:
        low = ln.lower()
        for p in _PREFIXES:
            if low.startswith(p):
                ln = ln[len(p):].strip().strip('"')
                break
        # A bare "Topic:" prefix on the same line as the question.
        if ":" in ln and "?" not in ln.split(":", 1)[0] and len(ln.split(":", 1)[0].split()) <= 3:
            after = ln.split(":", 1)[1].strip()
            if "?" in after:
                ln = after
        if ln:
            candidates.append(ln)

    questions = [ln for ln in candidates if "?" in ln and len(ln.split()) >= MIN_WORDS]
    if questions:
        return questions[0][:400]

    # No proper question came back. A long statement is still better than a
    # one-word label, but a fragment is not worth showing anyone.
    long_enough = [ln for ln in candidates if len(ln.split()) >= MIN_WORDS]
    return long_enough[0][:400] if long_enough else ""


# Written options, used when the model is unavailable or returns nothing usable.
# Deliberately category-level: none of them contains a number or a claim the
# founder has not made.
FALLBACK_OPTIONS: dict[ProbeArea, list[str]] = {
    ProbeArea.PROBLEM_EVIDENCE: [
        "I have this problem myself",
        "I have spoken to people who have it",
        "I have seen it happen but not asked anyone yet",
        "It is mostly an assumption so far",
    ],
    ProbeArea.CUSTOMER_SPECIFICITY: [
        "One narrow group I can describe",
        "A few different groups",
        "Anyone with this problem",
        "I have not narrowed it down yet",
    ],
    ProbeArea.WHY_NOW: [
        "The technology only recently made it possible",
        "Costs have come down",
        "A rule or policy changed",
        "Nothing in particular has changed",
    ],
    ProbeArea.FREE_SUBSTITUTE: [
        "They use a free tool",
        "They pay for something else",
        "They do it manually",
        "They put up with it and do nothing",
    ],
    ProbeArea.PRODUCT_STATE: [
        "A working version people can use",
        "A rough prototype",
        "Designs or a landing page only",
        "Nothing built yet, just the idea",
    ],
    ProbeArea.MARKET_SIZE: [
        "I have a rough estimate I can explain",
        "I know the number for my campus or city",
        "I have seen a figure in a report",
        "I have not worked this out yet",
    ],
    ProbeArea.GTM: [
        "My own campus or community",
        "Social media and content",
        "Partnerships with institutions",
        "Paid ads",
        "I have not thought about this yet",
    ],
    ProbeArea.PRICING: [
        "A monthly fee per person",
        "A one-off fee",
        "Institutions pay, users are free",
        "I have not decided a price",
    ],
    ProbeArea.EXECUTION: [
        "I ship something most weeks",
        "I finished the main build recently",
        "I have made a start but progress is slow",
        "I have not built anything yet",
    ],
    ProbeArea.TEAM: [
        "Just me",
        "Me and one co-founder",
        "A small team of three or more",
        "Me plus people helping informally",
    ],
    ProbeArea.TRACTION: [
        "People are paying",
        "People are using it but not paying",
        "Some people have signed up or shown interest",
        "Nothing yet, it is not launched",
    ],
    ProbeArea.BUSINESS_MODEL: [
        "A subscription",
        "A one-off payment",
        "Free for users, someone else pays",
        "I have not decided yet",
    ],
    ProbeArea.MOAT: [
        "Information we build up over time",
        "A partnership or access others do not have",
        "Something technically hard to copy",
        "Nothing yet, honestly",
    ],
    ProbeArea.LONG_TERM_VISION: [
        "Change how this whole process works",
        "Make it affordable for people priced out today",
        "Become the standard tool in this industry",
        "I have not thought that far ahead",
    ],
    ProbeArea.FOUNDER_FIT: [
        "I have lived this problem",
        "I have worked in this industry",
        "I researched it and found it interesting",
        "I am new to it and learning",
    ],
    ProbeArea.COMPANY_SETUP: [
        "I work on this full time",
        "The company is registered",
        "Our ownership split is agreed in writing",
        "We have a mentor or advisor",
        "Nothing yet, none of these",
    ],
    ProbeArea.FUNDING: [
        "New funding would mostly go on building the product",
        "New funding would mostly go on reaching customers",
        "I would want mentors who know this industry",
        "I would want introductions to customers",
        "I have not worked out the money side yet",
    ],
    ProbeArea.NEXT_STEPS: [
        "My next milestones are planned with dates",
        "I know the biggest risk and I am working on it",
        "I have changed something because of feedback",
        "I have not planned that far yet",
    ],
}

# Written options for a FOLLOW-UP, where they differ from the first question's.
# Re-offering the first question's options on the follow-up is how a founder got
# asked about the problem three times: they tapped "I have spoken to people", were
# asked for specifics, and were shown "I have spoken to people" again. A
# follow-up on the problem asks for the evidence behind it, so its options are
# kinds of evidence.
FOLLOWUP_FALLBACK_OPTIONS: dict[ProbeArea, list[str]] = {
    ProbeArea.PROBLEM_EVIDENCE: [
        "I have spoken to a few people informally",
        "I ran proper interviews with people who have it",
        "I have watched people struggle but not asked them",
        "I have only read about it online",
    ],
}

# Topics whose answers are naturally a list: problems, customer groups, reasons,
# alternatives, channels, advantages, background, ambitions, ways of sizing a
# market. One founder can truthfully pick several, so these questions ALWAYS allow
# more than one, and the model is told to write options that combine. Left to the
# model, it read "first-time founders, technical teams, OR serial entrepreneurs?"
# as pick-one, when a founder can serve more than one of them.
MULTI_AREAS: frozenset[ProbeArea] = frozenset({
    ProbeArea.PROBLEM_EVIDENCE,
    ProbeArea.CUSTOMER_SPECIFICITY,
    ProbeArea.WHY_NOW,
    ProbeArea.FREE_SUBSTITUTE,
    ProbeArea.MARKET_SIZE,
    ProbeArea.GTM,
    ProbeArea.MOAT,
    ProbeArea.FOUNDER_FIT,
    ProbeArea.LONG_TERM_VISION,
})
# Everything else (how much is built, team size, traction, shipping pace, pricing
# and business model) is usually a ladder where one answer rules out the rest, so
# there the model decides question by question.

# Areas whose WRITTEN fallback options can all be true at once. Narrower than
# MULTI_AREAS: the written customer options are a ladder ("one narrow group" vs
# "anyone"), so ticking two would contradict itself.
FALLBACK_MULTI: frozenset[ProbeArea] = frozenset({
    ProbeArea.PROBLEM_EVIDENCE,
    ProbeArea.WHY_NOW,
    ProbeArea.FREE_SUBSTITUTE,
    ProbeArea.MARKET_SIZE,
    ProbeArea.GTM,
    ProbeArea.MOAT,
    ProbeArea.FOUNDER_FIT,
    ProbeArea.LONG_TERM_VISION,
    ProbeArea.COMPANY_SETUP,
    ProbeArea.FUNDING,
    ProbeArea.NEXT_STEPS,
})

# Always offered, whatever the model produces. The first keeps an honest gap
# honest; the second stops the options from becoming a cage.
CONCEDE = "I have not looked into this yet"
FREEFORM = "Something else — let me type it"


# How the client joins several tapped options into one answer. Must match JOIN in
# frontend/app/interview/page.tsx — it is how we read back what was chosen.
JOIN = "; "


def chosen(transcript: list[Turn], area: ProbeArea) -> list[str]:
    """Everything the founder has already said in this area, piece by piece.

    Tapped options arrive joined by JOIN, so splitting recovers them. Used to
    make sure an option is never offered twice in the same area: re-offering the
    answer someone just gave is a loop, not a question.
    """
    out: list[str] = []
    for t in transcript:
        if t.area is area and t.answer:
            out.extend(p.strip() for p in t.answer.split(JOIN.strip()) if p.strip())
    return out


def _clean_options(raw, exclude=(), limit: int = 5) -> list[str]:
    """Model-written options that pass the rules; may be empty."""
    banned = {str(x).strip().lower() for x in exclude}
    out: list[str] = []
    for o in (raw or [])[:limit]:
        text = " ".join(str(o).split()).strip(' ".')
        if not text or any(ch.isdigit() for ch in text):
            continue
        if len(text.split()) > 12 or text.lower() in {x.lower() for x in out}:
            continue
        if text.lower() in banned:
            continue
        out.append(text[:80])
    return out


def _build_options(raw, area: ProbeArea, exclude=(), follow_up: bool = False,
                   limit: int = 4) -> tuple[list[str], bool]:
    """Options to show, and whether they are the model's own.

    Any option containing a digit is dropped. A tapped option becomes the
    founder's answer in the transcript, and the report treats the transcript as
    their own words, so an option may never invent a figure for them.

    Anything already said in this area is dropped too, including from the written
    fallback, so a follow-up can never offer back the answer it is following up.
    """
    banned = {str(x).strip().lower() for x in exclude}
    out = _clean_options(raw, exclude, limit=max(limit, 5))
    used_model = len(out) >= 2
    if not used_model:
        written = (FOLLOWUP_FALLBACK_OPTIONS.get(area) if follow_up else None) \
            or FALLBACK_OPTIONS.get(area, [])
        out = [o for o in written if o.lower() not in banned]

    out = out[:limit]
    if not any(o.lower().startswith("i have not") or "not decided" in o.lower()
               or "nothing yet" in o.lower() for o in out):
        out.append(CONCEDE)
    out.append(FREEFORM)
    return out, used_model


def _options(raw, area: ProbeArea) -> list[str]:
    """Clean model-written options, then guarantee the two escape hatches."""
    return _build_options(raw, area)[0]


def _multi(raw_flag, raw_options, area: ProbeArea, options: list[str],
           used_model: Optional[bool] = None) -> bool:
    """Whether the client should let the founder tap more than one option.

    The model's flag is trusted only for the model's own options. When we fell
    back to the written ones, the written answer decides. With fewer than two
    real options there is nothing to combine, so never.
    """
    real = [o for o in options if o not in (CONCEDE, FREEFORM)]
    if len(real) < 2:
        return False
    if used_model is None:
        used_model = len(_clean_options(raw_options)) >= 2
    if not used_model:
        return area in FALLBACK_MULTI
    # On list-like topics the model was told to write combinable options, so a
    # "false" from it is overruled rather than trusted.
    if area in MULTI_AREAS:
        return True
    return raw_flag is True or str(raw_flag).strip().lower() == "true"


def _recent(transcript: list[Turn], n: int = 4) -> str:
    lines = []
    for t in transcript[-n:]:
        lines.append(f"Q: {t.question}")
        if t.answer:
            lines.append(f"A: {t.answer}")
    return "\n".join(lines) or "(nothing yet)"


async def ask(
    profile: StartupProfile,
    archetype: str,
    area: ProbeArea,
    is_follow_up: bool,
    transcript: list[Turn],
    suggested_followup: str = "",
    missing: str = "",
    unclear: bool = False,
    gap_fill: bool = False,
    deepen: bool = False,
    known: str = "",
    established: str = "",
    remembered: str = "",
) -> Ask:
    already = chosen(transcript, area)

    # The written question, with no model call (see WRITTEN_FIRST). A returning
    # founder is the exception: "is that still true?" beats asking it all again.
    if (area in WRITTEN_FIRST and not is_follow_up and not gap_fill and not deepen
            and not known.startswith("last time:")):
        options, _ = _build_options(None, area, already, False, limit=5)
        return Ask(FALLBACK[area], options, _multi(None, None, area, options, False))

    # The first question about the problem, with nothing said about it yet. This is
    # where people stall: describing the problem from a blank box is the hardest
    # thing in the interview. We already know what the product is and who it is
    # for, so offer the problems it could plausibly be solving and let them pick or
    # correct. They are hypotheses for the founder to choose, not claims: picking
    # one is the founder saying it, and the evidence for it is asked next.
    problem_first = (
        area is ProbeArea.PROBLEM_EVIDENCE and not is_follow_up and not gap_fill
        and not deepen and not already and not known.startswith("last time:")
    )
    limit = 5 if problem_first else 4

    # A gap fill needs a fresh angle, so never reuse the earlier follow-up wording.
    # The evaluator's suggestion is used only if it is a real question — otherwise
    # we fall through and write one properly.
    #
    # When it is usable, the evaluator's wording is kept exactly (it knows what was
    # missing) and the model is asked ONLY for the tappable options. Follow-ups used
    # to ship with no options at all, on the grounds that any option would be a
    # guess at the founder's specifics. That was too strict: an option can describe
    # the KIND of evidence ("I spoke to a few people informally") without inventing
    # a name or a number, and forcing people to type at the hardest question is
    # exactly where they quit.
    fixed = ""
    if is_follow_up and not gap_fill:
        fixed = _clean(suggested_followup)

    cfg = ARCHETYPES[archetype]

    if fixed:
        mode = (
            "The next question has ALREADY been written and must be used word for word:\n"
            f"\"{fixed}\"\n"
            "Put it in the \"question\" field unchanged. Your job here is only the tappable options.\n"
            "This is a follow-up: their last answer was light on detail"
            f"{(' — what would help: ' + missing) if missing else ''}.\n"
            "The options must describe the KIND of evidence, experience or situation behind their "
            "earlier answer — for example: spoke to a few people informally / ran proper interviews / "
            "watched it happen but did not ask anyone / read about it online. Never a specific name, "
            "number, place, date or event: only the founder knows those, and they must type them. "
            "Include the honest option that they have not looked into it yet."
        )
    elif gap_fill:
        # We asked once and got nothing usable. Come back with the plainest
        # possible version and say why we are asking again.
        mode = (
            "You asked about this earlier and did not get enough to work with. Ask again in the "
            "simplest possible words, from a different angle, with a concrete example of an answer "
            "that would help. Make it easy to answer in one sentence. Do not imply they failed to "
            "answer properly."
        )
    elif is_follow_up and unclear:
        # They misread the question. That is a problem with our wording, not their
        # answer, so rephrase rather than pressing the same words harder.
        mode = (
            "Their answer suggests the question was not clear to them. Ask the SAME thing again, "
            "but reworded more plainly and concretely, with a short example of the kind of answer "
            "that would help. Do not imply they avoided anything."
        )
    elif is_follow_up:
        mode = (
            f"Their answer was responsive but light on detail. What would help: {missing or 'something more specific'}. "
            "Ask about the same point again, more specifically, and make clear what kind of detail is useful. "
            "Stay courteous — they may simply not have the information."
        )
    elif remembered and known.startswith("last time:"):
        # They have been through this before and we know their old answer. Asking
        # the same question again wastes the memory; asking "has it changed" uses
        # it, and a startup three months on is exactly where the old answer may
        # no longer hold.
        mode = (
            f"This founder has done this before. Topic: {AREA_INTENT[area]}\n"
            f"What they said previously: {known}\n"
            "Ask whether that is still true, in one question. Reference what they said so it "
            "is obvious you remember. Make it easy to answer 'still the same' or to describe "
            "what changed. Do not ask them to repeat it from scratch."
        )
    elif deepen:
        # They answered, but briefly. Go one level down rather than re-asking.
        mode = (
            f"They have already answered about: {AREA_INTENT[area]}\n"
            f"What they said: {known or 'see the exchange above'}\n"
            "Ask ONE more question that goes a level deeper on the SAME topic. Ask for the "
            "specific thing behind what they said: the example, the number, the name, the "
            "sequence of events. Do not re-ask what they already answered, and do not imply "
            "their first answer was inadequate."
        )
    elif problem_first:
        mode = (
            "This is the first question about the PROBLEM. Ask which problem they are solving: "
            "only the problem, not the evidence for it (that is asked next). Invite them to pick "
            "the closest options or describe it in their own words.\n"
            "The options matter most here. Write 4 or 5 DIFFERENT problem statements this product "
            "could plausibly be solving, worked out from the one-liner, customer and industry "
            "above. Each names a pain the CUSTOMER has, in plain words, not a feature of the "
            "product.\n"
            "  Good: \"Student founders freeze when judges ask hard questions\"\n"
            "  Bad: \"An AI that gives pitch feedback\" (that is the solution, not the problem)\n"
            "Make them genuinely different pains, or the same pain for different reasons, so "
            "that choosing one tells you something. Under 12 words each. No numbers. Set multi "
            "to true: more than one can be true."
        )
    elif known:
        # We already know something here. Ask the sharper version.
        mode = (
            f"Ask a new question about: {AREA_INTENT[area]}.\n"
            f"You ALREADY know this much: {known}\n"
            "Do not ask for what you already know. Ask the next thing down — the narrower, "
            "more specific question that builds on it."
        )
    else:
        mode = f"Ask a new question about: {AREA_INTENT[area]}."

    if area in MULTI_AREAS:
        mode += (
            "\n\nOn this topic one founder can truthfully give several answers at once, and they "
            "will be able to tick more than one option. So:\n"
            "- Write options that can all be true together: different groups, reasons, channels "
            "or kinds of evidence. Never a ladder or an either/or set such as \"mostly X\" / "
            "\"mostly Y\" / \"an even mix\".\n"
            "- Unless the question was already written for you above, phrase it so picking "
            "several makes sense: \"Which of these…\", \"Who "
            "among…\", ending with something like \"pick any that fit\". Not \"Is it A, B, or C?\".\n"
            "- Set multi to true."
        )

    if already:
        mode += (
            "\n\nThey have ALREADY chosen or said these in this area. Never offer any of them "
            "again as an option; offer what would go one level deeper instead:\n"
            + "\n".join(f"- {a}" for a in already[:8])
        )

    system = (
        f"You are interviewing a founder about their startup. Your manner: {cfg['voice']}\n\n"
        "You are a business analyst having a conversation, not a form. You have read "
        "everything they have said so far and your question must show it.\n\n"
        "Write exactly ONE question. Rules:\n"
        "- Be specific to THEIR idea. Never ask a question you could ask any startup.\n"
        "  Weak: \"Who is your target customer?\" when they already said college students.\n"
        "  Strong: \"Which college students — first years, final years, or a particular course?\"\n"
        "- Never ask for something they have already told you.\n"
        "- Plain English. No jargon, no startup slang, no sarcasm.\n"
        "- If a business word is unavoidable, explain it in the question itself.\n"
        "  Instead of \"what traction do you have?\", ask \"how many people have used it or "
        "signed up so far?\"\n"
        "- Make it obvious what information would answer it.\n"
        "- Neutral and respectful. Never accuse, challenge or imply they are avoiding something.\n"
        "- Never say \"give me\" or demand numbers. Ask what they have found or measured.\n"
        "- Write ONE COMPLETE SENTENCE ending in a question mark, between 12 and 30 words.\n"
        "  Never a label, a heading, or a fragment.\n"
        "  Too short: \"Traction?\" / \"Status\" / \"Pricing?\" — these are not questions.\n"
        "  Right: \"How many students have signed up or used it so far, even informally?\"\n"
        "- Where it helps, add a short clause saying what an answer might look like.\n\n"
        "Then give 3 or 4 likely answers they could tap instead of typing. Rules for those:\n"
        "- Short. Under 10 words each. Written in the founder's own voice, starting \"I\" or "
        "\"They\" or \"We\" where it reads naturally.\n"
        "- Specific to THIS business, not generic.\n"
        "- They must cover genuinely different answers, including the unflattering one. If "
        "\"nobody has used it yet\" is a real possibility, offer it.\n"
        "- NEVER include a number, a figure, a price or a date. Tapping one makes it their "
        "answer, and putting a number they never said into their own words is forbidden.\n"
        "- Never make one option obviously the 'right' one.\n\n"
        "Then set \"multi\": true if several of your options could all be true for this founder "
        "at the same time (kinds of evidence, channels, reasons, sources of an advantage), or "
        "false if they are alternatives where only one applies (stage, team size, pricing model, "
        "how much is built).\n\n"
        'Output ONLY this JSON: {"question":"...","options":["...","...","..."],"multi":false}'
    )
    prompt = f"""STARTUP: {profile.name} — {profile.oneLiner}
STAGE: {profile.stage} | CUSTOMER: {profile.targetCustomer or 'unspecified'}
INDUSTRY: {profile.industry or 'unspecified'}

WHAT YOU ALREADY KNOW FROM THIS CONVERSATION:
{established or '(nothing yet — this is the first question)'}
{(chr(10) + "FROM EARLIER SESSIONS WITH THIS FOUNDER:" + chr(10) + remembered) if remembered else ""}

RECENT EXCHANGE:
{_recent(transcript)}

{mode}"""

    follow_up = is_follow_up or gap_fill
    try:
        data = await complete_json(prompt, system=system, max_tokens=600, temperature=0.6) or {}
        if not data:
            log.warning("questioner got no usable JSON for %s; using written options", area)
        # The evaluator's follow-up wording wins over anything the model rewrote.
        question = fixed or _clean(str(data.get("question", ""))) or FALLBACK[area]
        raw_options = data.get("options")
        options, used_model = _build_options(raw_options, area, already, follow_up, limit)
        # The problem-statement hint only fits when the problem statements came
        # through; on the written fallback the question is the two-part one.
        return Ask(question, options,
                   _multi(data.get("multi"), raw_options, area, options, used_model),
                   PROBLEM_FIRST_HINT if (problem_first and used_model) else "")
    except NoAPIKey:
        raise  # misconfiguration must surface, not hide behind a canned question
    except Exception as e:
        log.warning("questioner failed, using fallback for %s: %s", area, e)
        options, _ = _build_options(None, area, already, follow_up, limit)
        return Ask(fixed or FALLBACK[area], options,
                   _multi(None, None, area, options, False))
