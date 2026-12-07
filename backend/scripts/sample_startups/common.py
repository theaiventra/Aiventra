"""Shared builders for the sample startups. Scores are put through the real
rubric so their bands and "to the next level" lines match real reports."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # backend/
from app import rubric  # noqa: E402

LABELS = {k: rubric.RUBRICS[k]["label"] for k in rubric.CATEGORY_KEYS}


def score(key, value, reason, detail, evidence, confidence="medium"):
    lo_hi = rubric.band_for(key, value)
    return {
        "key": key, "label": LABELS[key], "score": value, "reason": reason,
        "confidence": confidence, "detail": detail, "evidence": evidence[:80],
        "band": f"{lo_hi[0]}-{lo_hi[1]}" if lo_hi else "",
        "toNextLevel": rubric.next_level(key, value),
    }


def check_scores(scores):
    keys = [s["key"] for s in scores]
    assert keys == list(rubric.CATEGORY_KEYS), keys
    return round(sum(s["score"] for s in scores) / len(scores), 1)


def src(title, url):
    return {"title": title, "url": url}


def risks(rows):
    out = []
    for i, (title, sev, cat, desc, why, mit) in enumerate(rows, 1):
        out.append({"id": f"r{i}", "title": title, "severity": sev, "category": cat,
                    "description": desc, "whyItMatters": why, "mitigation": mit})
    cats = {r["category"] for r in out}
    assert cats == {"business", "technical", "market", "execution"}, cats
    return out


def roadmap(rows):
    return [{"id": f"m{i}", "week": w, "title": t, "body": b, "priority": p,
             "impact": imp, "difficulty": d, "owner": o}
            for i, (w, t, b, p, imp, d, o) in enumerate(rows, 1)]


def checklist(rows):
    return [{"id": f"c{i}", "group": g, "label": l} for i, (g, l) in enumerate(rows, 1)]


def questions(specific, ctx):
    """Twenty: the startup's own, then the ones every investor asks."""
    shared = [
        ("Team", f"Why is this team the one that wins {ctx['space']}?",
         "Every early bet is mostly a bet on the people.",
         "One specific thing the team has done or seen that competitors have not, tied to the hardest part of this business."),
        ("Execution", "What did you ship in the last 30 days, and what did it change?",
         "Speed of learning is the best predictor at this stage.",
         "Two or three concrete releases or experiments, each with what was learned and what changed because of it."),
        ("Market", "Walk me through your market size from the bottom up.",
         "Top-down numbers from reports tell an investor nothing about your reachable market.",
         f"Number of {ctx['unit']} you can reach × what each pays per year, with the weakest assumption named."),
        ("Traction", "Which customer would be most upset if you disappeared tomorrow, and why?",
         "Tests whether anyone depends on the product yet.",
         "A named customer, how often they use it, and what they would go back to doing without it."),
        ("Defensibility", "If a well-funded competitor copied your product next quarter, what would still be yours?",
         "Investors need to see what compounds, not what is merely first.",
         "Something that grows with use — data, relationships, workflow lock-in — with evidence it has already started."),
        ("Model", "What does it cost you to serve one customer for a month?",
         "Gross margin decides whether growth makes money or burns it.",
         "A rupee figure broken into its parts (model or infrastructure costs, support, payments), and how it falls with scale."),
        ("Risk", "What would make you shut this down?",
         "Founders who can name their kill condition are taking the risk seriously.",
         "A specific, measurable condition and a date by which you will know."),
        ("Ask", "What exactly will this round get done, and what will be true at the end of it?",
         "The raise has to buy proof, not just time.",
         "Three milestones with numbers, the money each needs, and why those milestones make the next round easy."),
    ]
    rows = list(specific) + shared
    assert len(rows) == 20, len(rows)
    return [{"category": c, "question": q, "why": w, "goodAnswer": g} for c, q, w, g in rows]


def card(slug, listing, founder, report):
    from_tier = lambda o: 1 if o >= 7 else 2 if o >= 5 else 3  # noqa: E731
    return {
        "startupId": f"sample-{slug}", "name": listing["name"], "oneLiner": listing["oneLiner"],
        "logoUrl": None, "sector": listing["sector"], "stage": listing["stage"], "city": listing["city"],
        "raising": listing["raising"], "raiseAmountInr": listing.get("raiseAmountInr"),
        "tractionVerified": False, "dpiitRecognised": listing.get("dpiitRecognised", False),
        "overall": report["overall"], "tier": from_tier(report["overall"]),
        "headline": report["headline"], "reportDate": report["createdAtIso"],
        "updatedAt": report["createdAtIso"],
        "founder": {"name": founder["fullName"], "photoUrl": None, "role": founder["role"],
                    "commitment": founder["commitment"]},
    }
