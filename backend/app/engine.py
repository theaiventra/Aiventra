"""
The state machine. PURE — no network, no API keys, no I/O.

The model classifies an answer; this module decides what happens next. Keeping
that boundary is what stops the interviewer drifting into agreeableness, and it
means every behavioural rule is testable in milliseconds.
"""
from dataclasses import dataclass
from typing import Literal, Optional

from .models import (
    ARCHETYPES, AREA_LABELS, DEPTH_CONFIG, QUICK_AREAS, AreaState, ProbeArea, Verdict,
)

Action = Literal["follow_up", "ask_new", "fill_gap", "end"]

# An area may be asked about at most this many times in total, across the normal
# walk and the gap sweep. Without it, an area we can never get a usable answer
# for would be asked forever.
MAX_PROBES_PER_AREA = 3


@dataclass(frozen=True)
class Move:
    action: Action
    area: Optional[ProbeArea] = None


def areas_for(depth: str) -> list[ProbeArea]:
    return list(QUICK_AREAS) if depth == "quick" else list(ProbeArea)


def max_followups_for(depth: str, archetype: str) -> int:
    """Depth caps follow-ups; an archetype may be gentler still, never harsher."""
    return min(DEPTH_CONFIG[depth]["max_followups"], ARCHETYPES[archetype]["max_followups"])


def max_turns_for(depth: str) -> int:
    return DEPTH_CONFIG[depth]["max_turns"]


def fresh_checklist(depth: str = "full") -> list[AreaState]:
    return [AreaState(area=a, label=AREA_LABELS[a]) for a in areas_for(depth)]


def _by_area(checklist: list[AreaState]) -> dict[ProbeArea, AreaState]:
    return {c.area: c for c in checklist}


def first_area(archetype: str, dreading: str = "") -> ProbeArea:
    priority: list[ProbeArea] = ARCHETYPES[archetype]["priority"]
    return priority[0]


def has_usable_answer(state: AreaState) -> bool:
    """Whether we got something we can write a report section from.

    "I have not researched that yet" IS usable — it is a real answer, it tells us
    where the gap is, and re-asking it would only annoy someone who has already
    been honest. Only a missing answer, or one we never managed to make sense of,
    counts as a gap.
    """
    if state.verdict is None:
        return False
    if state.verdict is Verdict.UNCLEAR:
        return False
    return True


def gaps(checklist: list[AreaState]) -> list[ProbeArea]:
    """Areas with nothing usable behind them, that we may still ask about."""
    return [
        c.area for c in checklist
        if not has_usable_answer(c) and c.probeCount < MAX_PROBES_PER_AREA
    ]


def is_resolved(state: AreaState, max_followups: int) -> bool:
    """Finished when they answered, said they do not know, or we have asked enough.

    UNCLEAR gets one rephrase and then we move on — if our wording did not land the
    second time, asking a third time is our failure, not theirs.
    """
    if state.verdict in (Verdict.ANSWERED, Verdict.NOT_RESEARCHED):
        return True
    if state.verdict is Verdict.UNCLEAR and state.probeCount > 1:
        return True
    if state.verdict in (Verdict.PARTIAL, Verdict.DODGED) and state.probeCount > max_followups:
        return True
    return False


def record_answer(
    checklist: list[AreaState],
    area: ProbeArea,
    verdict: Verdict,
    missing: str = "",
    quote: str = "",
) -> list[AreaState]:
    """Return a new checklist with this area updated. Never mutates the input."""
    out: list[AreaState] = []
    for c in checklist:
        if c.area != area:
            out.append(c.model_copy())
            continue
        out.append(
            c.model_copy(update={
                "verdict": verdict,
                "probeCount": c.probeCount + 1,
                "missing": missing or None,
                "evidenceQuote": quote or c.evidenceQuote,
            })
        )
    return out


def decide_next(
    checklist: list[AreaState],
    archetype: str,
    turn_number: int,
    max_turns: int,
    current_area: Optional[ProbeArea] = None,
    depth: str = "full",
) -> Move:
    cfg = ARCHETYPES[archetype]
    max_followups: int = max_followups_for(depth, archetype)
    allowed = set(a.area for a in checklist)
    # keep archetype priority order, but only over the areas this depth covers
    priority: list[ProbeArea] = [a for a in cfg["priority"] if a in allowed]
    lookup = _by_area(checklist)

    if turn_number >= max_turns:
        return Move("end")

    # Stay on the current area while it is unresolved and we have pushes left.
    if current_area is not None:
        cur = lookup.get(current_area)
        if cur and not is_resolved(cur, max_followups):
            if cur.probeCount <= max_followups:
                return Move("follow_up", current_area)

    for area in priority:
        state = lookup.get(area)
        if state is None:
            continue
        if state.verdict is None:
            return Move("ask_new", area)

    # Gap sweep. Every area has been asked at least once, but some produced
    # nothing we can build a report from. Rather than generating a report with a
    # hollow section, come back to those — reworded — while budget remains.
    for area in priority:
        state = lookup.get(area)
        if state is not None and not has_usable_answer(state) and state.probeCount < MAX_PROBES_PER_AREA:
            return Move("fill_gap", area)

    return Move("end")


def progress(checklist: list[AreaState], max_followups: int = 2) -> tuple[int, int]:
    done = sum(1 for c in checklist if is_resolved(c, max_followups))
    return done, len(checklist)


def weakest_areas(checklist: list[AreaState], n: int = 3) -> list[ProbeArea]:
    """Areas the founder handled worst — used to seed the mock investor."""
    # UNCLEAR ranks as neutral: a question they misread says nothing about the business.
    rank = {
        Verdict.DODGED: 0,
        Verdict.PARTIAL: 1,
        Verdict.NOT_RESEARCHED: 2,
        Verdict.UNCLEAR: 3,
        Verdict.ANSWERED: 4,
    }
    scored = [c for c in checklist if c.verdict is not None]
    scored.sort(key=lambda c: (rank.get(c.verdict, 9), -c.probeCount))
    return [c.area for c in scored[:n]]
