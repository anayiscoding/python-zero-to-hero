"""Authentication, password reset, and user settings routes."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field

from ..config import RESET_TOKEN_EXPIRY_SECONDS, SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS
from ..database import db_session
from ..gamification import compute_level
from ..security import (
    create_session_token,
    get_current_user,
    get_optional_user,
    hash_password,
    hash_reset_token,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class SignupRequest(BaseModel):
    email: str = Field(..., min_length=4, max_length=200)
    name: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=6, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    theme: str | None = Field(default=None, pattern="^(light|dark)$")
    daily_goal_minutes: int | None = Field(default=None, ge=5, le=180)
    weekly_goal_lessons: int | None = Field(default=None, ge=1, le=50)
    ai_level: str | None = Field(default=None, pattern="^(absolute_beginner|curious_learner|intermediate)$")


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6, max_length=128)


def _format_user(user: dict[str, Any]) -> dict[str, Any]:
    level_info = compute_level(int(user.get("xp", 0)))
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "created_at": user["created_at"],
        "xp": int(user["xp"]),
        "level": level_info,
        "current_streak": int(user["current_streak"]),
        "longest_streak": int(user["longest_streak"]),
        "total_learning_seconds": int(user["total_learning_seconds"]),
        "daily_goal_minutes": int(user["daily_goal_minutes"]),
        "weekly_goal_lessons": int(user["weekly_goal_lessons"]),
        "theme": user["theme"],
        "ai_level": user["ai_level"],
        "last_lesson_id": user["last_lesson_id"],
    }


def _set_session_cookie(response: Response, token: str, request: Request | None = None) -> None:
    is_https = False
    if request is not None:
        proto = request.headers.get("x-forwarded-proto", request.url.scheme)
        is_https = proto == "https"
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=is_https,
        max_age=SESSION_MAX_AGE_SECONDS,
        path="/",
    )


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, request: Request, response: Response) -> dict[str, Any]:
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Please enter your name.")

    pw_hash = hash_password(payload.password)
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        cur = conn.execute(
            "INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)",
            (email, name, pw_hash),
        )
        user_id = cur.lastrowid
        conn.execute(
            "INSERT INTO user_profiles (user_id, last_lesson_id) VALUES (?, ?)",
            (user_id, "m1-l1"),
        )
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
            (user_id,),
        ).fetchone()

    token = create_session_token(int(user_id), email)
    _set_session_cookie(response, token, request)
    return {"user": _format_user(dict(row)), "token": token}


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response) -> dict[str, Any]:
    email = payload.email.strip().lower()
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT u.id, u.email, u.name, u.password_hash, u.created_at,
                   p.xp, p.level_name, p.current_streak, p.longest_streak,
                   p.last_active_date, p.total_learning_seconds,
                   p.daily_goal_minutes, p.weekly_goal_lessons,
                   p.theme, p.ai_level, p.last_lesson_id
            FROM users u
            JOIN user_profiles p ON p.user_id = u.id
            WHERE u.email = ?
            """,
            (email,),
        ).fetchone()
    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    user_dict = dict(row)
    user_dict.pop("password_hash", None)
    token = create_session_token(int(user_dict["id"]), email)
    _set_session_cookie(response, token, request)
    return {"user": _format_user(user_dict), "token": token}


@router.post("/logout")
def logout(response: Response) -> dict[str, bool]:
    response.delete_cookie(SESSION_COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
def me(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    if not user:
        return {"authenticated": False, "user": None}
    return {"authenticated": True, "user": _format_user(user)}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest) -> dict[str, Any]:
    email = payload.email.strip().lower()
    with db_session() as conn:
        user = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if not user:
            return {
                "ok": True,
                "message": "If an account exists for that email, a password reset link has been generated.",
            }
        raw_token = secrets.token_urlsafe(24)
        token_hash = hash_reset_token(raw_token)
        expires_at = (datetime.now(timezone.utc) + timedelta(seconds=RESET_TOKEN_EXPIRY_SECONDS)).isoformat()
        conn.execute(
            "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
            (user["id"], token_hash, expires_at),
        )
    return {
        "ok": True,
        "message": "Password reset instructions are ready. Use the reset code below within 15 minutes.",
        "reset_token": raw_token,
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest) -> dict[str, Any]:
    token_hash = hash_reset_token(payload.token.strip())
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        reset_row = conn.execute(
            """
            SELECT id, user_id, expires_at, used
            FROM password_resets
            WHERE token_hash = ?
            """,
            (token_hash,),
        ).fetchone()
        if not reset_row or int(reset_row["used"]) == 1 or reset_row["expires_at"] < now_iso:
            raise HTTPException(status_code=400, detail="This reset token is invalid or has expired.")
        new_hash = hash_password(payload.new_password)
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (new_hash, reset_row["user_id"]))
        conn.execute("UPDATE password_resets SET used = 1 WHERE id = ?", (reset_row["id"],))
    return {"ok": True, "message": "Your password has been updated! You can now log in."}


@router.put("/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        if payload.name is not None:
            conn.execute("UPDATE users SET name = ? WHERE id = ?", (payload.name.strip(), user["id"]))
        updates: list[str] = []
        params: list[Any] = []
        if payload.theme is not None:
            updates.append("theme = ?")
            params.append(payload.theme)
        if payload.daily_goal_minutes is not None:
            updates.append("daily_goal_minutes = ?")
            params.append(payload.daily_goal_minutes)
        if payload.weekly_goal_lessons is not None:
            updates.append("weekly_goal_lessons = ?")
            params.append(payload.weekly_goal_lessons)
        if payload.ai_level is not None:
            updates.append("ai_level = ?")
            params.append(payload.ai_level)
        if updates:
            updates.append("updated_at = datetime('now')")
            params.append(user["id"])
            conn.execute(f"UPDATE user_profiles SET {', '.join(updates)} WHERE user_id = ?", params)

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
            (user["id"],),
        ).fetchone()
    return {"user": _format_user(dict(row))}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
        if not row or not verify_password(payload.current_password, row["password_hash"]):
            raise HTTPException(status_code=400, detail="Current password is incorrect.")
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(payload.new_password), user["id"]),
        )
    return {"ok": True, "message": "Password changed successfully."}
