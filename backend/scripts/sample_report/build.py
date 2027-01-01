"""Builds frontend/lib/report-mock-screening.json: the screening checklist and
the rejection risks of the sample report at /report/aiventra.

Run from anywhere:  python backend/scripts/sample_report/build.py

The sample interview and the yes / partly / no answers below are written by
hand. Everything else is the real code a generated report goes through:
screening.score checks every quote and adds up the points, screening.marks turns
the answers into marks, and rejection.select picks the risks from
app/rejection_risk_table.json. So the sample shows exactly what the engine
gives for this interview. tests/test_sample_report.py fails if the committed
file falls out of step with the checklist, the table or the rule.
"""
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))

from app import rejection, screening  # noqa: E402
from app.models import ProbeArea as P, StartupProfile, Turn  # noqa: E402
from app.verify import transcript_text  # noqa: E402

OUT = BACKEND.parent / "frontend" / "lib" / "report-mock-screening.json"

# The same profile as FULL_REPORT.profile in frontend/lib/report-mock.ts.
PROFILE = StartupProfile(
    name="Aiventra",
    oneLiner="An AI startup consultant that interviews founders, refuses vague answers, and "
             "produces an investor-readiness report grounded in what they actually said.",
    industry="B2B SaaS · AI", stage="mvp",
    targetCustomer="Pre-seed founders preparing to raise",
    team="Solo technical founder", country="India",
)

# One answer per interview area, consistent with the rest of the sample report.
INTERVIEW: list[tuple[P, str, str]] = [
    (P.PROBLEM_EVIDENCE, "What problem are you solving, and how do you know it is real?",
     "Founders walk into investor meetings unprepared. I have not spoken to any founders yet. "
     "The problem statement came from my own planning notes."),
    (P.CUSTOMER_SPECIFICITY, "Who exactly is this for?",
     "Pre-seed founders in India who are preparing for their first investor or incubator "
     "meeting, starting with student founders on my campus."),
    (P.FREE_SUBSTITUTE, "What do they use today instead?",
     "Most founders open ChatGPT or Claude and ask it to play an investor. Others practise with "
     "friends. I think ChatGPT is too generic, but I have not run that comparison."),
    (P.PRODUCT_STATE, "What exists today?",
     "The interview and the report both work end to end, and it is deployed. I wrote all of the "
     "code myself. So far only I have used it."),
    (P.TRACTION, "Has anyone used it, paid, or come back?",
     "There are no users yet, no revenue and no letters of intent."),
    (P.BUSINESS_MODEL, "Who pays, and how?",
     "Founders would pay a monthly subscription, and later incubators would buy a licence. "
     "I have not put a price in front of anyone."),
    (P.PRICING, "What would you charge, and what does one customer cost you?",
     "I have not tested a price, and I have not measured what one full session costs me in "
     "model calls."),
    (P.MARKET_SIZE, "How many people could buy this?",
     "I do not have a number yet. I have not counted how many founders prepare for a raise "
     "each year."),
    (P.GTM, "How will you reach them?",
     "I will start on campus through V-NEST, E-Cell and hackathon teams. After campus I do not "
     "have a channel yet."),
    (P.MOAT, "What stops someone copying this?",
     "It keeps asking until the answer is specific, where ChatGPT accepts a vague answer and "
     "moves on. I planned an investor database as the long-term edge, but it does not exist."),
    (P.WHY_NOW, "Why is now the right time?",
     "Language models became good enough to judge an answer in the last two years, and the cost "
     "per call keeps falling."),
    (P.TEAM, "Who is building it?",
     "It is just me. I do the product, the code and the customer work."),
    (P.EXECUTION, "How fast do you move?",
     "I built the full interview and report on my own, alongside my coursework. Before this I "
     "shipped and ran a production AI product on my own."),
    (P.FOUNDER_FIT, "Why are you the right person?",
     "I am a first-year computer science student specialising in AI and machine learning."),
    (P.LONG_TERM_VISION, "Where does this go if it works?",
     "Student founders outside the big cities get the kind of preparation that today only "
     "accelerator cohorts get."),
    (P.COMPANY_SETUP, "Is the company set up, and who is full time?",
     "The company is not registered and I have not set a date. I am a full-time student, so "
     "this is part time. No mentor is involved yet."),
    (P.FUNDING, "How long does your money last, and what do you want from an incubator?",
     "I am spending almost nothing and I have not worked out a runway. I am not raising now. "
     "From an incubator I would want introductions to founders and a mentor who has sold to "
     "accelerators."),
    (P.NEXT_STEPS, "What happens next, and what is the biggest risk?",
     "First I will run the ChatGPT comparison this week, then five founder sessions in the next "
     "two weeks. The biggest risk is that founders cannot tell this apart from ChatGPT, and the "
     "comparison is how I test it."),
]


def yes(quote: str) -> dict:
    return {"answer": "yes", "quote": quote}


def no(missing: str, quote: str = "", partly: bool = False) -> dict:
    return {"answer": "no", "quote": quote, "missing": missing, "partly": partly}


# What the model's one job produces: yes or no per question, with the founder's words.
ANSWERS: dict[str, dict] = {
    "N1": yes("Pre-seed founders in India who are preparing for their first investor or incubator meeting"),
    "N2": no("A count of customer conversations, and one described in detail.",
             "I have not spoken to any founders yet."),
    "N3": yes("Most founders open ChatGPT or Claude and ask it to play an investor."),
    "N4": no("What founders spend on preparation today, in their words or from a named source."),
    "T1": no("Real use by someone who is not on the team.", "So far only I have used it."),
    "T2": no("One payment, signed pilot or written intent.",
             "There are no users yet, no revenue and no letters of intent."),
    "T3": no("One example of a user coming back.",
             "There are no users yet, no revenue and no letters of intent."),
    "T4": no("Users, revenue or growth, with how each was measured."),
    "T5": no("A start date at least three months back, and the work done since."),
    "S1": yes("An AI startup consultant that interviews founders, refuses vague answers, and "
              "produces an investor-readiness report grounded in what they actually said."),
    "S2": yes("It keeps asking until the answer is specific, where ChatGPT accepts a vague answer and moves on."),
    "S3": no("Own technology, data others cannot get, or an exclusive partner, existing today.",
             "I planned an investor database as the long-term edge, but it does not exist."),
    "S4": no("A test or result showing it questions better than a general assistant.",
             "I think ChatGPT is too generic, but I have not run that comparison."),
    "S5": yes("First I will run the ChatGPT comparison this week, then five founder sessions in the next two weeks."),
    "M1": yes("Most founders open ChatGPT or Claude and ask it to play an investor."),
    "M2": no("A market figure with its source or calculation.", "I do not have a number yet."),
    "M3": yes("Language models became good enough to judge an answer in the last two years, and "
              "the cost per call keeps falling."),
    "M4": no("The next customer group or channel, and how to reach it.",
             "After campus I do not have a channel yet."),
    "B1": no("A price or price range for the named payer.",
             "Founders would pay a monthly subscription, and later incubators would buy a licence.",
             partly=True),
    "B2": no("The cost of serving one customer, and whether the price covers it.",
             "I have not measured what one full session costs me in model calls."),
    "B3": no("Months of runway, or monthly spend and cash in hand.",
             "I have not worked out a runway."),
    "B4": no("The main uses of new funding, with rough amounts.", "I am not raising now."),
    "F1": no("A second person with a founder role.", "It is just me."),
    "F2": no("Founder roles that are named and do not fully overlap.",
             "I do the product, the code and the customer work."),
    "F3": yes("I wrote all of the code myself."),
    "F4": yes("I am a first-year computer science student specialising in AI and machine learning."),
    "F5": no("One founder working on this full time.",
             "I am a full-time student, so this is part time."),
    "F6": no("A written ownership split, once there is a second founder."),
    "F7": yes("Before this I shipped and ran a production AI product on my own."),
    "F8": no("A named mentor and what they have helped with.", "No mentor is involved yet."),
    "R1": no("One example of feedback and what changed because of it."),
    "R2": yes("The biggest risk is that founders cannot tell this apart from ChatGPT, and the "
              "comparison is how I test it."),
    "R3": yes("From an incubator I would want introductions to founders and a mentor who has sold to accelerators."),
    "I1": yes("Student founders outside the big cities get the kind of preparation that today "
              "only accelerator cohorts get."),
    "I2": no("Registration, or a date for it within three months.",
             "The company is not registered and I have not set a date."),
}


def build() -> dict:
    transcript = [Turn(area=a, question=q, answer=ans) for a, q, ans in INTERVIEW]
    assert set(ANSWERS) == set(screening.BY_ID), "one answer per checklist item"
    result = screening.score(ANSWERS, PROFILE, transcript)
    said = transcript_text(transcript)
    table = rejection.load_table()
    risks = rejection.select(screening.marks(ANSWERS, result, said), table, said)
    return {
        "screening": result.model_dump(mode="json"),
        "rejection_table_version": int(table["version"]),
        "rejection_risks": [r.model_dump(mode="json") for r in risks],
    }


def render() -> str:
    return json.dumps(build(), indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    OUT.write_text(render(), encoding="utf-8")
    data = build()
    s = data["screening"]
    print(f"wrote {OUT}: score {s['score']} ({s['earned']}/{s['possible']}), "
          f"{s['yes']} yes, {s['no']} no; risks "
          + ", ".join(r["checklist_item"] for r in data["rejection_risks"]))
