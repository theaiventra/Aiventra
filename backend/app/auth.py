"""
Verifying who the caller is.

Supabase issues the JWT; this only checks it. There is no session table and no
server-side login state, so the backend stays stateless and cold starts stay
cheap.

Note what this module does NOT do: it never decides what a user may read. That
is Row Level Security's job, enforced by the database on every query. A token
proves identity; the database enforces authorisation. Keeping those separate is
how rule 1 stops being something I have to remember.
"""
import logging
from typing import Optional

import jwt
from fastapi import Header, HTTPException

from .config import get_settings

log = logging.getLogger("aiventra.auth")


class Principal:
    """The authenticated caller, plus the raw token to pass to the database."""
    __slots__ = ("user_id", "email", "token")

    def __init__(self, user_id: str, email: str, token: str):
        self.user_id = user_id
        self.email = email
        self.token = token


def _decode(token: str) -> dict:
    s = get_settings()
    if not s.supabase_jwt_secret:
        raise HTTPException(503, "Accounts are not configured on this server.")
    try:
        return jwt.decode(
            token, s.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated"
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    except jwt.InvalidTokenError as e:
        log.warning("rejected a token: %s", e)
        raise HTTPException(401, "Not signed in.")


def _from_header(authorization: Optional[str]) -> Optional[Principal]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None
    claims = _decode(token)
    uid = claims.get("sub")
    if not uid:
        raise HTTPException(401, "Not signed in.")
    return Principal(uid, claims.get("email", ""), token)


async def require_user(authorization: str = Header(default="")) -> Principal:
    """Dependency for endpoints that must have an account behind them."""
    who = _from_header(authorization)
    if who is None:
        raise HTTPException(401, "Sign in to use this.")
    return who


async def optional_user(authorization: str = Header(default="")) -> Optional[Principal]:
    """Dependency for endpoints that work signed out.

    The interview itself stays usable without an account — the aha moment has to
    come before the signup wall, or nobody reaches it.
    """
    try:
        return _from_header(authorization)
    except HTTPException:
        return None
