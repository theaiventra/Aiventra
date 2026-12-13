import os
from functools import lru_cache
from dotenv import load_dotenv

load_dotenv()


class Settings:
    anthropic_key: str = os.getenv("ANTHROPIC_API_KEY", "").strip()
    gemini_key: str = os.getenv("GEMINI_API_KEY", "").strip()

    # Web research. Optional — without one, competitor findings are clearly
    # labelled as unverified rather than presented as fact.
    tavily_key: str = os.getenv("TAVILY_API_KEY", "").strip()
    brave_key: str = os.getenv("BRAVE_API_KEY", "").strip()
    serper_key: str = os.getenv("SERPER_API_KEY", "").strip()
    search_chain: list[str] = [
        p.strip() for p in os.getenv("SEARCH_CHAIN", "tavily,brave,serper").split(",") if p.strip()
    ]

    # --- Supabase: accounts and memory across sessions ---
    # anon key only. The service_role key bypasses Row Level Security and must
    # never reach this process or the browser.
    supabase_url: str = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    supabase_anon_key: str = os.getenv("SUPABASE_ANON_KEY", "").strip()
    supabase_jwt_secret: str = os.getenv("SUPABASE_JWT_SECRET", "").strip()
    env: str = os.getenv("ENV", "development")
    report_signing_secret: str = os.getenv("REPORT_SIGNING_SECRET", "").strip()

    # --- The automatic first check of an uploaded revenue PDF ---
    # A password for exactly one thing: storing that check's result, through the
    # record_proof_check() function in migrations/006. It is NOT the service_role
    # key and opens nothing else. Migration 006 creates it; copy it from there
    # into Render. Empty means the automatic check is switched off and proofs
    # are reviewed by hand only, as before.
    proof_check_secret: str = os.getenv("PROOF_CHECK_SECRET", "").strip()

    model_chain: list[str] = [
        m.strip() for m in os.getenv(
            "MODEL_CHAIN",
            "anthropic:claude-sonnet-5-5,anthropic:claude-haiku-5-5,gemini:gemini-flash-latest",
        ).split(",") if m.strip()
    ]
    evaluator_chain: list[str] = [
        m.strip() for m in os.getenv(
            "EVALUATOR_CHAIN",
            "anthropic:claude-haiku-5-5,gemini:gemini-flash-lite-latest",
        ).split(",") if m.strip()
    ]
    # Who may choose the model from the website (Settings -> AI model).
    # Unset: nobody — every request uses the chains above.
    # Set: only a browser that has entered this passcode. The models it can pick
    # are fixed in model_client.MODEL_OPTIONS; a request never names a model.
    model_picker_passcode: str = os.getenv("MODEL_PICKER_PASSCODE", "").strip()
    # "true" lets every visitor choose, no passcode. Every visitor then decides
    # what each report costs you, so keep a spend limit in the Claude Console.
    model_picker_open: bool = os.getenv("MODEL_PICKER_OPEN", "").strip().lower() in ("1", "true", "yes")
    allowed_origins: list[str] = [
        o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()
    ]
    # Vercel issues a production domain plus a unique domain per preview
    # deployment. A static list only ever matches one of them, so allow a
    # pattern too. Empty by default — opt in via env.
    allowed_origin_regex: str = os.getenv("ALLOWED_ORIGIN_REGEX", "").strip()

    MAX_TURNS: int = 20
    MAX_FOLLOWUPS: int = 2
    MAX_ANSWER_CHARS: int = 4000
    # Must stay at or above the longest interview (DEPTH_CONFIG max_turns: full = 36),
    # or /api/interview/turn refuses the founder's last few answers with a 413.
    MAX_TRANSCRIPT_TURNS: int = 40

    def has_any_key(self) -> bool:
        return bool(self.anthropic_key or self.gemini_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
