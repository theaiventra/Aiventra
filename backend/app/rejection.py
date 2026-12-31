"""
The three rejection risks: what a selection panel is most likely to turn this
application down for, picked by a fixed rule from the screening checklist.

Same thesis as the rest: the model classifies, Python decides. The model has
already marked each checklist item (app/screening.py). Nothing here calls a
model. The rule:

  1. Drop items marked yes, and items with no entry in rejection_risk_table.json.
  2. Score each remaining item: rejection_weight x 1.0 for "no", x 0.5 for "partly".
  3. Sort by score, highest first. A tie follows the order of the table file.
  4. Take the first three and number them rank 1 to 3.

The risk, the panel question and the first fix are copied from the table as
written. The founder's quote is kept only when it is an exact piece of what the
founder said; otherwise it is None.

select() is pure. build() is what the report calls: it adds the switch, reads
the table file, and never raises.
"""
import json
import logging
import os
from pathlib import Path
from typing import Any, Iterable, Optional

from .models import RejectionRisk

log = logging.getLogger("aiventra.rejection")

# Inside app/, which the Dockerfile copies into the image (rule 7).
TABLE_PATH = Path(__file__).with_name("rejection_risk_table.json")

MAX_RISKS = 3
MARK_FACTOR: dict[str, float] = {"no": 1.0, "partly": 0.5}

SWITCH = "SHOW_REJECTION_BLOCK"


def enabled() -> bool:
    """Off unless SHOW_REJECTION_BLOCK is set to on. Read on every call, so
    changing it in Render needs a redeploy and nothing else."""
    return os.getenv(SWITCH, "").strip().lower() in ("on", "1", "true", "yes")


def load_table(path: Optional[Path] = None) -> dict:
    with open(path or TABLE_PATH, encoding="utf-8") as f:
        return json.load(f)


def exact_quote(quote: Any, said: str) -> Optional[str]:
    """The quote, unchanged, when it is an exact piece of what the founder said.
    Stricter than verify.verify_quote on purpose: no case or spacing leeway."""
    if not isinstance(quote, str) or not quote.strip():
        return None
    return quote if quote in (said or "") else None


def _field(mark: Any, name: str) -> Any:
    return mark.get(name) if isinstance(mark, dict) else getattr(mark, name, None)


def select(marks: Iterable[Any], table: dict, said: str) -> list[RejectionRisk]:
    """marks: one per checklist item, each with checklist_item, mark and quote.
    table:  the parsed rejection_risk_table.json.
    said:   the founder's transcript, as one string.

    The first mark for an item wins. A mark that is not "no" or "partly"
    (yes, or an item never asked or never checked) is not a risk.
    """
    entries: dict[str, tuple[int, dict]] = {}
    for position, entry in enumerate(table.get("items") or []):
        entries.setdefault(str(entry["checklist_item"]), (position, entry))

    scored: list[tuple[float, int, dict, Any]] = []
    seen: set[str] = set()
    for mark in marks or []:
        item = str(_field(mark, "checklist_item") or "")
        if not item or item in seen:
            continue
        seen.add(item)
        factor = MARK_FACTOR.get(str(_field(mark, "mark") or "").strip().lower())
        if factor is None or item not in entries:
            continue
        position, entry = entries[item]
        scored.append((float(entry["rejection_weight"]) * factor, position, entry,
                       _field(mark, "quote")))

    scored.sort(key=lambda row: (-row[0], row[1]))
    return [
        RejectionRisk(
            rank=rank, checklist_item=str(entry["checklist_item"]), risk=entry["risk"],
            founder_quote=exact_quote(quote, said),
            panel_question=entry["panel_question"], first_fix=entry["first_fix"],
        )
        for rank, (_, _, entry, quote) in enumerate(scored[:MAX_RISKS], start=1)
    ]


def build(marks: Iterable[Any], said: str) -> tuple[list[RejectionRisk], Optional[int]]:
    """The block for one report, and the version of the table it was made from.

    Switch off, or any failure at all, gives ([], None). A founder who sat
    through the interview must get their report whatever happens in here.
    """
    if not enabled():
        return [], None
    try:
        table = load_table()
        return select(marks, table, said), int(table["version"])
    except Exception as e:
        log.warning("rejection risks failed: %s", e)
        return [], None


def hide_from_investor(body: Any) -> Any:
    """A copy of a stored report with the block emptied. Only the founder sees
    their rejection risks; every response to the investor side goes through this."""
    if not isinstance(body, dict):
        return body
    return {**body, "rejection_risks": [], "rejection_table_version": None}
