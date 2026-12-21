import time
from collections import defaultdict, deque

import httpx
import jwt
from fastapi import HTTPException

from app.config import Settings

_jwks_clients: dict[str, jwt.PyJWKClient] = {}
_hits: dict[str, deque] = defaultdict(deque)


def verify_user(token: str | None, s: Settings) -> dict | None:
    """Returns JWT claims, or None only when AUTH_REQUIRED=false (local development)."""
    if not s.auth_required:
        return None
    if not token:
        raise HTTPException(401, "Sign in to use recitation assessment.")
    try:
        header = jwt.get_unverified_header(token)
        if header.get("alg") == "HS256":
            if not s.supabase_jwt_secret:
                raise HTTPException(500, "Server is missing SUPABASE_JWT_SECRET.")
            return jwt.decode(token, s.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated")
        if not s.supabase_url:
            raise HTTPException(500, "Server is missing SUPABASE_URL.")
        client = _jwks_clients.setdefault(s.supabase_url, jwt.PyJWKClient(f"{s.supabase_url}/auth/v1/.well-known/jwks.json"))
        key = client.get_signing_key_from_jwt(token).key
        return jwt.decode(token, key, algorithms=[header["alg"]], audience="authenticated")
    except HTTPException:
        raise
    except jwt.PyJWTError:
        raise HTTPException(401, "Your session is invalid or expired. Please sign in again.")


def rate_limit(key: str, s: Settings) -> None:
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= s.rate_limit_per_minute:
        raise HTTPException(429, "Too many requests. Please wait a minute.")
    q.append(now)


async def plan_allows(token: str, s: Settings) -> bool:
    """Asks the database (as the user, via RLS-respecting RPC) whether today's free allowance is used up."""
    if not s.auth_required or not s.supabase_url or not s.supabase_anon_key:
        return True
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(
            f"{s.supabase_url}/rest/v1/rpc/can_start_ai_assessment",
            headers={"apikey": s.supabase_anon_key, "Authorization": f"Bearer {token}"},
            json={},
        )
    if r.status_code >= 400:
        raise HTTPException(502, "Could not verify your plan.")
    return bool(r.json())


async def record_session(token: str, s: Settings, user_id: str, body: dict, findings: list[dict]) -> str | None:
    """Stores assessment METADATA only (never audio). Returns the session id, or None if it could not be saved."""
    if not s.supabase_url or not s.supabase_anon_key:
        return None
    h = {"apikey": s.supabase_anon_key, "Authorization": f"Bearer {token}", "Content-Type": "application/json", "Prefer": "return=representation"}
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.post(f"{s.supabase_url}/rest/v1/recitation_sessions", headers=h, json={**body, "user_id": user_id})
            if r.status_code >= 400:
                return None
            sid = r.json()[0]["id"]
            if findings:
                await c.post(
                    f"{s.supabase_url}/rest/v1/recitation_findings",
                    headers={**h, "Prefer": "return=minimal"},
                    json=[{"session_id": sid, "user_id": user_id, **{k: f[k] for k in ("ayah", "word_index", "kind", "expected", "heard", "confidence", "tier")}} for f in findings],
                )
            return sid
    except httpx.HTTPError:
        return None
