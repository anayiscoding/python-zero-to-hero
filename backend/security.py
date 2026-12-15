"""Password hashing, signed session tokens, and FastAPI auth dependencies."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from typing import Any

from fastapi import Depends, HTTPException, Request, status
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from .config import SECRET_KEY, SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS
from .database import db_session

_serializer = URLSafeTimedSerializer(SECRET_KEY, salt="pyhero-auth-v1")


def hash_password(password: str) -> str:
    """Hash a plaintext password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 310_000)
    return f"pbkdf2_sha256$310000${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored PBKDF2 hash."""
    try:
        algo, iter_str, salt, expected_hex = stored_hash.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations)
        return hmac.compare_digest(dk.hex(), expected_hex)
    except (ValueError, TypeError):
        return False


def create_session_token(user_id: int, email: str) -> str:
    """Create a signed session token for cookie or header authentication."""
    return _serializer.dumps({"uid": user_id, "email": email})


def decode_session_token(token: str) -> dict[str, Any] | None:
    """Validate and decode a signed session token, returning payload or None."""
    try:
        data = _serializer.loads(token, max_age=SESSION_MAX_AGE_SECONDS)
        if isinstance(data, dict) and "uid" in data:
            return data
    except (BadSignature, SignatureExpired):
        return None
    return None


def hash_reset_token(token: str) -> str:
    """Hash a password reset token before storing in SQLite."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _extract_token(request: Request) -> str | None:
    """Extract session token from HTTPOnly cookie or Authorization Bearer header."""
    cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return None


def get_optional_user(request: Request) -> dict[str, Any] | None:
    """Return authenticated user record if valid session exists, else None."""
    token = _extract_token(request)
    if not token:
        return None
    payload = decode_session_token(token)
    if not payload:
        return None
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT u.id, u.email, u.name, u.created_at,
                   p.xp, p.level_name, p.current_streak, p.longest_streak,
                   p.last_active_date, p.total_learning_seconds,
                   p.daily_goal_minutes, p.weekly_goal_lessons,
                   p.theme, p.ai_level, p.last_lesson_id
            FROM users u
            JOIN user_profiles p ON p.user_id = u.id
            WHERE u.id = ?
            """,
            (payload["uid"],),
        ).fetchone()
        return dict(row) if row else None


def get_current_user(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    """Require an authenticated user or raise HTTP 401."""
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Please log in to access your learning progress.",
        )
    return user
