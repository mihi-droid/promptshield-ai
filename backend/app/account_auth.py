import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID

from fastapi import HTTPException

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
parsed_url = urlsplit(SUPABASE_URL)
if SUPABASE_URL and (
    parsed_url.scheme != "https" or not parsed_url.hostname
    or not parsed_url.hostname.endswith(".supabase.co")
    or parsed_url.netloc != parsed_url.hostname or parsed_url.path
    or parsed_url.query or parsed_url.fragment
):
    raise ValueError("SUPABASE_URL must be a hosted Supabase project origin")
if SUPABASE_KEY and not SUPABASE_KEY.startswith("sb_publishable_"):
    raise ValueError("SUPABASE_PUBLISHABLE_KEY must be a publishable key")

configured = bool(SUPABASE_URL and SUPABASE_KEY)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Authorization headers belong only to this project's verified origin.
        return None


def verify_account(header: str) -> str:
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 8192 or any(char.isspace() for char in token):
        raise HTTPException(401, "Invalid authorization.")
    if not configured:
        raise HTTPException(503, "Account verification is unavailable.")
    request = Request(
        f"{SUPABASE_URL}/auth/v1/user",
        headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {token}"},
    )
    try:
        with build_opener(NoRedirect).open(request, timeout=5) as response:
            user = json.load(response)
    except HTTPError as error:
        if error.code in (400, 401, 403):
            raise HTTPException(401, "Invalid or expired session.") from None
        raise HTTPException(503, "Account verification is unavailable.") from None
    except (URLError, TimeoutError, ValueError):
        raise HTTPException(503, "Account verification is unavailable.") from None
    if not isinstance(user, dict) or user.get("role") != "authenticated" or user.get("is_anonymous"):
        raise HTTPException(401, "This session does not identify an account.")
    try:
        return str(UUID(user["id"]))
    except (KeyError, ValueError, TypeError):
        raise HTTPException(503, "Account verification is unavailable.") from None
