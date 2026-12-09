from app.config import get_settings
from app.models import DEPTH_CONFIG


def test_server_turn_cap_allows_every_turn_an_interview_can_reach():
    """The engine plans up to max_turns questions; /api/interview/turn rejects a
    transcript longer than MAX_TRANSCRIPT_TURNS. If the cap were lower, a full
    interview would fail with a 413 a few questions before it was due to end."""
    cap = get_settings().MAX_TRANSCRIPT_TURNS
    for depth, cfg in DEPTH_CONFIG.items():
        assert cfg["max_turns"] <= cap, f"{depth} interview can reach {cfg['max_turns']} turns, cap is {cap}"
