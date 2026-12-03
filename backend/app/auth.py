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
from functools import lru_cache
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


@lru_cache(maxsize=1)
def _jwks_client() -> Optional[jwt.PyJWKClient]:
    """Public keys for asymmetric tokens, fetched once and cached.

    Supabase has moved to asymmetric JWT signing keys (ES256). Projects created
    before that still issue HS256 tokens signed with the shared secret, and a
    migrated project can have both in flight while old sessions expire. So this
    verifies whichever the token actually claims rather than assuming.

    Asymmetric is the better arrangement anyway: the server holds only a public
    key, so there is no shared secret to leak from Render.
    """
    url = get_settings().supabase_url
    if not url:
        return None
    try:
        return jwt.PyJWKClient(f"{url}/auth/v1/.well-known/jwks.json", cache_keys=True)
    except Exception as e:                       # rule 4: guard every third-party call
        log.warning("could not reach the JWKS endpoint: %s", e)
        return None


def _decode(token: str) -> dict:
    s = get_settings()
    try:
        alg = (jwt.get_unverified_header(token) or {}).get("alg", "")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Not signed in.")

    opts = {"audience": "authenticated"}
    try:
        if alg == "HS256":
            if not s.supabase_jwt_secret:
                raise HTTPException(503, "Accounts are not configured on this server.")
            return jwt.decode(token, s.supabase_jwt_secret, algorithms=["HS256"], **opts)

        if alg in ("ES256", "RS256"):
            client = _jwks_client()
            if client is None:
                raise HTTPException(503, "Accounts are not configured on this server.")
            key = client.get_signing_key_from_jwt(token).key
            return jwt.decode(token, key, algorithms=[alg], **opts)

        log.warning("token signed with an algorithm we do not accept: %r", alg)
        raise HTTPException(401, "Not signed in.")
    except HTTPException:
        raise
    except jwt.PyJWKError as e:
        # A server problem, not a bad token: most often `cryptography` is not
        # installed, so ES256 cannot be checked. Say so loudly in the logs.
        log.error("cannot verify %s tokens on this server: %s", alg, e)
        raise HTTPException(503, "Could not verify your session. Try again.")
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    except jwt.InvalidTokenError as e:
        log.warning("rejected a token: %s", e)
        raise HTTPException(401, "Not signed in.")
    except Exception as e:
        # A JWKS fetch failure must not read as "your token is bad".
        log.warning("could not verify a token: %s", e)
        raise HTTPException(503, "Could not verify your session. Try again.")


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
