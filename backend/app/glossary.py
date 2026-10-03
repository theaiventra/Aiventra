"""
Plain-English definitions for every piece of business vocabulary the product uses.

Rules for writing these, learned from a user who asked "what does traction mean?":
  - one sentence of meaning, then an example
  - never explain a term using another unexplained term
  - written for someone who has never read anything about startups

Only terms that actually appear in the product are here. Adding unused terms
would make the help panel longer without helping anyone.
"""
from .models import ProbeArea

# term -> (short meaning, concrete example)
GLOSSARY: dict[str, tuple[str, str]] = {
    "traction": (
        "Evidence that people are actually using, buying, or asking for your product.",
        "For example: 40 people signed up, 3 customers paid, or 12 people joined a waiting list.",
    ),
    "target customer": (
        "The specific group of people or businesses you are building the product for.",
        "For example: “final-year students applying for internships” rather than just “students”.",
    ),
    "market size": (
        "A rough estimate of how many people could buy your product, or how much money they spend on this problem today.",
        "For example: “around 4,000 startups in my city” is a perfectly good estimate.",
    ),
    "business model": (
        "How your product makes money — who pays, how much, and how often.",
        "For example: customers pay ₹500 once, or ₹200 every month.",
    ),
    "competitor": (
        "Another product, service, or method that solves the same problem your product solves.",
        "This includes free tools and people just doing the job manually.",
    ),
    "alternative": (
        "Whatever your customers use today instead of your product, including doing nothing.",
        "For example: a spreadsheet, a free app, asking a friend, or simply putting up with the problem.",
    ),
    "revenue": (
        "The money your business receives from customers, before costs are taken out.",
        "If 10 people pay you ₹100 each, your revenue is ₹1,000.",
    ),
    "margin": (
        "What is left from the money a customer pays you after you subtract what it cost you to serve them.",
        "If someone pays ₹100 and it costs you ₹30 to deliver, your margin is ₹70.",
    ),
    "recurring revenue": (
        "Money that comes in repeatedly from the same customer, rather than only once.",
        "A monthly subscription is recurring. A one-off purchase is not.",
    ),
    "customer acquisition": (
        "How you find people and turn them into customers.",
        "For example: word of mouth, social media, events, or advertising.",
    ),
    "retention": (
        "Whether people keep using your product after trying it once.",
        "If 10 people sign up and 7 come back next month, retention is good.",
    ),
    "churn": (
        "The share of customers who stop using or paying for your product.",
        "If 10 customers pay this month and 2 leave next month, that is churn.",
    ),
    "moat": (
        "Anything that makes it hard for a competitor to copy you and win.",
        "For example: information only you have, an exclusive partnership, or customers who would find it a hassle to switch.",
    ),
    "scalability": (
        "Whether you can serve many more customers without your costs or effort rising just as fast.",
        "Software usually scales well; anything needing an hour of your time per customer does not.",
    ),
    "go-to-market": (
        "Your plan for actually reaching customers and getting the product into their hands.",
        "For example: start with your own university, then expand to nearby colleges.",
    ),
    "distribution": (
        "The channels through which people find and get your product.",
        "For example: an app store, a partnership, a community, or search results.",
    ),
    "mvp": (
        "The simplest working version of your product — just enough to see whether people want it.",
        "It does not need to be polished or complete.",
    ),
    "validation": (
        "Checking whether people genuinely want your product, ideally before you build a lot of it.",
        "Talking to people who have the problem is the usual way.",
    ),
    "product-market fit": (
        "The point where a clear group of people want your product enough to keep using it and tell others.",
        "Most early products have not reached this yet, which is normal.",
    ),
    "pre-seed": (
        "The earliest stage of raising money, usually before a product has many users.",
        "Often a small amount from angel investors or an accelerator.",
    ),
    "cac": (
        "Customer acquisition cost — the average amount you spend to gain one customer.",
        "If you spend ₹10,000 on ads and get 100 customers, your CAC is ₹100.",
    ),
    "ltv": (
        "Lifetime value — the total money you expect one customer to pay you over the whole time they stay.",
        "If someone pays ₹200 a month for 10 months, their lifetime value is ₹2,000.",
    ),
    "tam": (
        "Total addressable market — the largest possible size of your market if everyone who could buy did.",
        "A rough, honest estimate is far better than a very large guess.",
    ),
    "swot": (
        "A simple four-part summary: strengths, weaknesses, opportunities and threats.",
        "Strengths and weaknesses are about you; opportunities and threats are about the world around you.",
    ),
    "investor readiness": (
        "How prepared your startup looks to someone deciding whether to invest in it.",
        "A low score early on is normal and simply shows what to work on next.",
    ),
    "runway": (
        "How long your money will last at your current spending rate.",
        "If you have ₹60,000 and spend ₹10,000 a month, your runway is six months.",
    ),
}

# Which terms are worth explaining next to which question. Kept short on purpose:
# two definitions beside a question is help, five is clutter.
AREA_TERMS: dict[ProbeArea, list[str]] = {
    ProbeArea.PROBLEM_EVIDENCE: ["validation"],
    ProbeArea.CUSTOMER_SPECIFICITY: ["target customer"],
    ProbeArea.WHY_NOW: [],
    ProbeArea.FREE_SUBSTITUTE: ["alternative", "competitor"],
    ProbeArea.PRODUCT_STATE: ["mvp"],
    ProbeArea.MARKET_SIZE: ["market size", "tam"],
    ProbeArea.GTM: ["go-to-market", "distribution"],
    ProbeArea.PRICING: ["margin", "recurring revenue"],
    ProbeArea.TEAM: [],
    ProbeArea.TRACTION: ["traction"],
    ProbeArea.BUSINESS_MODEL: ["business model", "revenue"],
    ProbeArea.MOAT: ["moat"],
    ProbeArea.LONG_TERM_VISION: [],
    ProbeArea.FOUNDER_FIT: [],
}


def terms_for(area: ProbeArea) -> list[dict]:
    """Definitions to show beside a question, ready for the UI."""
    out = []
    for key in AREA_TERMS.get(area, []):
        if key in GLOSSARY:
            meaning, example = GLOSSARY[key]
            out.append({"term": key, "meaning": meaning, "example": example})
    return out


def all_terms() -> list[dict]:
    """The full glossary, for the help panel. Alphabetical."""
    return [
        {"term": k, "meaning": m, "example": e}
        for k, (m, e) in sorted(GLOSSARY.items())
    ]
