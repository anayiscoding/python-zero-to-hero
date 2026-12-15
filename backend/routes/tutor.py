"""AI Learning Assistant routes."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..ai_tutor import generate_tutor_reply
from ..database import db_session
from ..security import get_current_user

router = APIRouter(prefix="/api/tutor", tags=["tutor"])


class TutorAskRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    code: str = Field(default="", max_length=15000)
    error_text: str = Field(default="", max_length=3000)
    lesson_id: str | None = None
    lesson_title: str = Field(default="", max_length=200)


@router.get("/history")
def get_history(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, lesson_id, role, message, created_at
            FROM ai_chat_history
            WHERE user_id = ?
            ORDER BY id ASC
            LIMIT 60
            """,
            (user["id"],),
        ).fetchall()
    return {"messages": [dict(r) for r in rows]}


@router.post("/ask")
def ask_tutor(
    payload: TutorAskRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    result = generate_tutor_reply(
        message=payload.message,
        code=payload.code,
        error_text=payload.error_text,
        lesson_title=payload.lesson_title,
        ai_level=user.get("ai_level", "absolute_beginner"),
    )
    with db_session() as conn:
        user_msg_stored = payload.message
        if payload.code.strip():
            user_msg_stored += f"\n\n```python\n{payload.code.strip()}\n```"
        conn.execute(
            "INSERT INTO ai_chat_history (user_id, lesson_id, role, message) VALUES (?, ?, 'user', ?)",
            (user["id"], payload.lesson_id, user_msg_stored),
        )
        conn.execute(
            "INSERT INTO ai_chat_history (user_id, lesson_id, role, message) VALUES (?, ?, 'assistant', ?)",
            (user["id"], payload.lesson_id, result["reply"]),
        )
    return result


@router.delete("/history")
def clear_history(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, bool]:
    with db_session() as conn:
        conn.execute("DELETE FROM ai_chat_history WHERE user_id = ?", (user["id"],))
    return {"ok": True}
