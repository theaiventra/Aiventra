"""
The scoring rubric. PURE — no network.

Why this exists: the analyst used to be handed a 0-10 scale with nothing defining
what a 6 meant. The same transcript could score 5.5 on one run and 7.2 on the
next, two founders' scores were not comparable, and a founder asking "why am I a
4?" could not be given an honest answer.

Three rules shape every band below.

1. **Anchor on evidence, never on how good the idea sounds.** A brilliant idea
   nobody has tested scores low. A dull idea with paying customers scores high.
   This is the same principle as the anti-fabrication gate, applied to scoring.

2. **Every band is observable in the transcript.** If a band cannot be checked
   against something the founder actually said, it is written wrong and the
   score becomes a vibe again.

3. **Scoring is classification, not judgement.** The model picks the band that
   matches; Python owns the number. Same thesis as the interview: the model
   classifies, Python decides.

The payoff is that a score stops being a verdict and becomes a ladder — each one
carries the specific thing that would move it up one level.
"""
from typing import Optional

# (lower, upper, what this level means — observable in the transcript)
Band = tuple[int, int, str]

RUBRICS: dict[str, dict] = {
    "problem": {
        "label": "The problem",
        "asks": "whether the problem is real, and who outside the founder has confirmed it",
        "bands": [
            (0, 2, "Asserted by the founder only. Nobody outside has been asked."),
            (3, 4, "The founder has the problem themselves, or has spoken to people informally."),
            (5, 6, "Several people outside the founder's own circle described the problem unprompted."),
            (7, 8, "People already spend money, or significant time, working around it today."),
            (9, 10, "Documented and repeated, with figures the founder measured themselves."),
        ],
    },
    "customer": {
        "label": "Who it is for",
        "asks": "how specifically the customer is defined",
        "bands": [
            (0, 2, "A broad category such as “students” or “small businesses”."),
            (3, 4, "A segment with one qualifier, such as “engineering students”."),
            (5, 6, "A narrow group the founder can describe and knows where to find."),
            (7, 8, "A named group the founder has already reached and spoken to."),
            (9, 10, "A specific group, with evidence that this group behaves differently from neighbouring ones."),
        ],
    },
    "market": {
        "label": "Market",
        "asks": "whether the size estimate has any basis",
        "bands": [
            (0, 2, "No estimate, or a very large number with no working behind it."),
            (3, 4, "A top-down figure quoted from somewhere, not reasoned through."),
            (5, 6, "A rough bottom-up estimate the founder can explain, even if crude."),
            (7, 8, "A bottom-up estimate with the assumptions named and at least one checked."),
            (9, 10, "Sized from the founder's own observed data, with the weakest assumption identified."),
        ],
    },
    "competition": {
        "label": "Competition",
        "asks": "whether the founder knows what customers use instead today",
        "bands": [
            (0, 2, "Claims there are no competitors, or has not thought about it."),
            (3, 4, "Names one or two obvious direct competitors."),
            (5, 6, "Names direct competitors and at least one free or manual alternative."),
            (7, 8, "Knows what each alternative does well, including why someone would stay with it."),
            (9, 10, "Has used the alternatives, knows their pricing, and can say precisely where they fail."),
        ],
    },
    "model": {
        "label": "Making money",
        "asks": "whether it is clear who pays and how",
        "bands": [
            (0, 2, "No idea who pays, or “we will figure out revenue later”."),
            (3, 4, "A revenue model named but not reasoned about."),
            (5, 6, "Clear who pays and how often, with the reasoning behind that choice."),
            (7, 8, "The payer has been asked, and the model fits how they already buy things."),
            (9, 10, "Someone has actually paid, and the model survived contact with a real transaction."),
        ],
    },
    "pricing": {
        "label": "Pricing",
        "asks": "whether the price has any basis and leaves a margin",
        "bands": [
            (0, 2, "No price in mind, or pricing has not been considered at all."),
            (3, 4, "A price picked by instinct, with no cost or comparison behind it."),
            (5, 6, "A price anchored to competitors or to what the customer spends today."),
            (7, 8, "A price tested in conversation with a potential customer, with cost-to-serve known."),
            (9, 10, "A price someone has paid, with a margin the founder can state."),
        ],
    },
    "gtm": {
        "label": "Reaching customers",
        "asks": "whether there is a concrete first route to customers",
        "bands": [
            (0, 2, "No route named, or “we will use social media” with nothing behind it."),
            (3, 4, "Several channels listed, none chosen, none tried."),
            (5, 6, "One specific first channel chosen, with a reason for choosing it."),
            (7, 8, "That channel has been tried at small scale and produced a response."),
            (9, 10, "A repeatable route with a known cost and conversion rate the founder measured."),
        ],
    },
    "defensibility": {
        "label": "Staying ahead",
        "asks": "what would stop a competitor, or a free AI tool, copying this",
        "bands": [
            (0, 2, "Nothing identified, or “we will move faster” / “we are first”."),
            (3, 4, "A product feature advantage that a competent team could rebuild."),
            (5, 6, "A plausible advantage that compounds over time, not yet started."),
            (7, 8, "An advantage already accumulating — data, a workflow, a partnership, a community."),
            (9, 10, "A demonstrable advantage a competitor could not match even knowing about it."),
        ],
    },
    "product": {
        "label": "What is built",
        "asks": "what actually works today, and whether the hard part is solved",
        "bands": [
            (0, 2, "Nothing built. An idea or a description only."),
            (3, 4, "Designs, a landing page, or a prototype the founder cannot hand to anyone."),
            (5, 6, "A working version someone outside the team could use unaided."),
            (7, 8, "Working, used by people outside the team, and the technically hard part is solved."),
            (9, 10, "Working, used regularly, and improving from how people actually use it."),
        ],
    },
    "traction": {
        "label": "Early results",
        "asks": "what has actually happened, measured rather than described",
        "bands": [
            (0, 2, "Nothing yet, or interest described in adjectives — “lots of interest”."),
            (3, 4, "Friends and immediate circle have said encouraging things."),
            (5, 6, "People outside the founder's circle have signed up or tried it."),
            (7, 8, "People have come back and used it more than once."),
            (9, 10, "People are paying, or using it habitually, and the founder has the numbers."),
        ],
    },
    "team": {
        "label": "Team",
        "asks": "who is building it and whether the gaps are known",
        "bands": [
            (0, 2, "Unclear who is doing what, or a team of unspecified people."),
            (3, 4, "Solo, or a team assembled without a clear reason for each person."),
            (5, 6, "Roles are clear, and the founder can name the skills they are missing."),
            (7, 8, "The team covers the skills this specific business most needs."),
            (9, 10, "The team has built and shipped something together before."),
        ],
    },
    "execution": {
        "label": "Execution",
        "asks": "how fast this founder turns a decision into a working thing",
        "bands": [
            (0, 2, "Long gap between deciding and doing. Little shipped."),
            (3, 4, "Progress is real but slow, or stalls when something gets hard."),
            (5, 6, "Ships regularly, in weeks rather than months."),
            (7, 8, "Ships quickly and has changed direction based on something learned."),
            (9, 10, "Consistently turns evidence into a shipped change within days."),
        ],
    },
    "readiness": {
        "label": "Ready for investors",
        "asks": "whether this could survive a selection panel today",
        "bands": [
            (0, 2, "Several core questions have no answer at all."),
            (3, 4, "The idea is clear but almost nothing is evidenced."),
            (5, 6, "Most areas have an answer; the key claims are still assumptions."),
            (7, 8, "The main claims are evidenced and the gaps are named honestly."),
            (9, 10, "Evidenced throughout, with the weakest point identified before anyone asks."),
        ],
    },
}

# What the report scores, in display order. Derived from the rubric so the two
# can never drift apart.
CATEGORY_KEYS: list[str] = list(RUBRICS.keys())


def band_for(key: str, score: float) -> Optional[Band]:
    """The band a score falls in.

    Bands are written as whole numbers (0-2, 3-4, ...) but scores are floats, so
    each band runs from its lower bound up to the next band's lower bound. A 2.5
    used to match nothing, which silently emptied the ladder.
    """
    bands = RUBRICS.get(key, {}).get("bands", [])
    for i, (lo, hi, text) in enumerate(bands):
        upper = bands[i + 1][0] if i + 1 < len(bands) else 10.0001
        if lo <= score < upper:
            return (lo, hi, text)
    return bands[-1] if bands and score >= bands[-1][0] else None


def next_level(key: str, score: float) -> str:
    """What the band above this one requires. The ladder rung, in plain words.

    Returns "" at the top band — there is nothing above a 9.
    """
    bands = RUBRICS.get(key, {}).get("bands", [])
    here = band_for(key, score)
    if not here:
        return ""
    for i, b in enumerate(bands):
        if b == here:
            return bands[i + 1][2] if i + 1 < len(bands) else ""
    return ""


def as_prompt(key: str) -> str:
    """One rubric, rendered for the model to classify against."""
    r = RUBRICS.get(key)
    if not r:
        return ""
    lines = [f"{r['label']} — {r['asks']}"]
    for lo, hi, text in r["bands"]:
        lines.append(f"  {lo}-{hi}: {text}")
    return "\n".join(lines)


def all_as_prompt() -> str:
    return "\n\n".join(as_prompt(k) for k in CATEGORY_KEYS)
