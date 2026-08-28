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

Action = Literal["follow_up", "ask_new", "end"]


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


def is_resolved(state: AreaState, max_followups: int) -> bool:
    """An area is finished when it was answered, conceded, or we ran out of pushes."""
    if state.verdict in (Verdict.ANSWERED, Verdict.CONCEDED):
        return True
    if state.verdict in (Verdict.VAGUE, Verdict.DODGED) and state.probeCount > max_followups:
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

    return Move("end")


def progress(checklist: list[AreaState], max_followups: int = 2) -> tuple[int, int]:
    done = sum(1 for c in checklist if is_resolved(c, max_followups))
    return done, len(checklist)


def weakest_areas(checklist: list[AreaState], n: int = 3) -> list[ProbeArea]:
    """Areas the founder handled worst — used to seed the mock investor."""
    rank = {Verdict.DODGED: 0, Verdict.VAGUE: 1, Verdict.CONCEDED: 2, Verdict.ANSWERED: 3}
    scored = [c for c in checklist if c.verdict is not None]
    scored.sort(key=lambda c: (rank.get(c.verdict, 9), -c.probeCount))
    return [c.area for c in scored[:n]]
