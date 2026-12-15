"""Learning progress, dashboard metrics, and achievements routes."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..curriculum_data import BADGE_DEFINITIONS, LEVEL_TIERS
from ..database import db_session
from ..gamification import compute_level, record_activity
from ..security import get_current_user

router = APIRouter(prefix="/api/progress", tags=["progress"])


class SaveCodeRequest(BaseModel):
    code: str = Field(..., max_length=30000)


class PracticeCompleteRequest(BaseModel):
    code: str = Field(default="", max_length=30000)


class RecordTimeRequest(BaseModel):
    minutes: int = Field(..., ge=1, le=60)


def _find_next_lesson(conn: Any, user_id: int, last_lesson_id: str | None) -> dict[str, Any] | None:
    ordered = conn.execute(
        """
        SELECT l.id, l.title, l.module_id, m.title AS module_title, m.order_index AS module_order
        FROM lessons l
        JOIN modules m ON m.id = l.module_id
        ORDER BY m.order_index, l.order_index
        """
    ).fetchall()
    completed = {
        r["lesson_id"]
        for r in conn.execute(
            "SELECT lesson_id FROM lesson_progress WHERE user_id = ? AND status = 'completed'",
            (user_id,),
        ).fetchall()
    }
    if last_lesson_id and last_lesson_id not in completed:
        for row in ordered:
            if row["id"] == last_lesson_id:
                return dict(row)
    for row in ordered:
        if row["id"] not in completed:
            return dict(row)
    return dict(ordered[0]) if ordered else None


@router.get("/dashboard")
def get_dashboard(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    """Return all personal dashboard stats, charts, recent history, and upcoming lessons."""
    with db_session() as conn:
        total_lessons = conn.execute("SELECT COUNT(*) AS cnt FROM lessons").fetchone()["cnt"]
        completed_rows = conn.execute(
            """
            SELECT lp.lesson_id, lp.completed_at, lp.best_quiz_score,
                   l.title, l.module_id, m.title AS module_title
            FROM lesson_progress lp
            JOIN lessons l ON l.id = lp.lesson_id
            JOIN modules m ON m.id = l.module_id
            WHERE lp.user_id = ? AND lp.status = 'completed'
            ORDER BY lp.completed_at DESC, lp.updated_at DESC
            """,
            (user["id"],),
        ).fetchall()
        completed_ids = {r["lesson_id"] for r in completed_rows}

        upcoming_rows = conn.execute(
            """
            SELECT l.id, l.title, l.estimated_minutes, l.xp_reward,
                   l.module_id, m.title AS module_title, m.order_index AS module_order
            FROM lessons l
            JOIN modules m ON m.id = l.module_id
            ORDER BY m.order_index, l.order_index
            """
        ).fetchall()
        upcoming = [dict(r) for r in upcoming_rows if r["id"] not in completed_ids][:5]

        quiz_stats = conn.execute(
            """
            SELECT COUNT(*) AS attempts,
                   COALESCE(AVG(percentage), 0) AS avg_score,
                   SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) AS passed_count
            FROM quiz_attempts
            WHERE user_id = ?
            """,
            (user["id"],),
        ).fetchone()

        recent_quizzes = conn.execute(
            """
            SELECT qa.lesson_id, qa.score, qa.total_questions, qa.percentage, qa.passed, qa.created_at,
                   l.title AS lesson_title
            FROM quiz_attempts qa
            JOIN lessons l ON l.id = qa.lesson_id
            WHERE qa.user_id = ?
            ORDER BY qa.created_at DESC, qa.id DESC
            LIMIT 7
            """,
            (user["id"],),
        ).fetchall()

        today_str = date.today().isoformat()
        today_act = conn.execute(
            "SELECT minutes_spent, lessons_completed, xp_earned FROM daily_activity WHERE user_id = ? AND activity_date = ?",
            (user["id"], today_str),
        ).fetchone()

        week_ago_str = (date.today() - timedelta(days=6)).isoformat()
        week_rows = conn.execute(
            """
            SELECT activity_date, minutes_spent, lessons_completed, xp_earned
            FROM daily_activity
            WHERE user_id = ? AND activity_date >= ?
            ORDER BY activity_date ASC
            """,
            (user["id"], week_ago_str),
        ).fetchall()
        week_map = {r["activity_date"]: dict(r) for r in week_rows}
        weekly_activity = []
        weekly_lessons_count = 0
        for offset in range(6, -1, -1):
            d = (date.today() - timedelta(days=offset)).isoformat()
            entry = week_map.get(d, {"minutes_spent": 0, "lessons_completed": 0, "xp_earned": 0})
            weekly_lessons_count += int(entry["lessons_completed"])
            weekly_activity.append(
                {
                    "date": d,
                    "label": date.fromisoformat(d).strftime("%a"),
                    "minutes": int(entry["minutes_spent"]),
                    "lessons": int(entry["lessons_completed"]),
                    "xp": int(entry["xp_earned"]),
                }
            )

        badges = conn.execute(
            "SELECT badge_id, title, description, icon, earned_at FROM user_achievements WHERE user_id = ? ORDER BY earned_at DESC",
            (user["id"],),
        ).fetchall()

        module_progress = conn.execute(
            """
            SELECT m.id, m.order_index, m.title,
                   COUNT(l.id) AS total_lessons,
                   SUM(CASE WHEN lp.status = 'completed' THEN 1 ELSE 0 END) AS completed_lessons
            FROM modules m
            JOIN lessons l ON l.module_id = m.id
            LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = ?
            GROUP BY m.id
            ORDER BY m.order_index
            """,
            (user["id"],),
        ).fetchall()

        continue_lesson = _find_next_lesson(conn, user["id"], user.get("last_lesson_id"))

    completed_count = len(completed_rows)
    completion_pct = int((completed_count / total_lessons) * 100) if total_lessons else 0
    total_minutes = int(user["total_learning_seconds"]) // 60
    today_minutes = int(today_act["minutes_spent"]) if today_act else 0
    daily_goal = int(user["daily_goal_minutes"])
    weekly_goal = int(user["weekly_goal_lessons"])

    return {
        "welcome_name": user["name"],
        "completion_pct": completion_pct,
        "completed_lessons_count": completed_count,
        "total_lessons_count": total_lessons,
        "level": compute_level(int(user["xp"])),
        "xp": int(user["xp"]),
        "current_streak": int(user["current_streak"]),
        "longest_streak": int(user["longest_streak"]),
        "total_learning_minutes": total_minutes,
        "daily_goal": {
            "target_minutes": daily_goal,
            "completed_minutes": today_minutes,
            "pct": min(100, int((today_minutes / max(1, daily_goal)) * 100)),
        },
        "weekly_goal": {
            "target_lessons": weekly_goal,
            "completed_lessons": weekly_lessons_count,
            "pct": min(100, int((weekly_lessons_count / max(1, weekly_goal)) * 100)),
        },
        "quiz_performance": {
            "attempts": int(quiz_stats["attempts"]),
            "avg_score": round(float(quiz_stats["avg_score"]), 1),
            "passed_count": int(quiz_stats["passed_count"] or 0),
            "recent": [dict(r) for r in reversed(recent_quizzes)],
        },
        "continue_lesson": continue_lesson,
        "recently_completed": [dict(r) for r in completed_rows[:5]],
        "upcoming_topics": upcoming,
        "weekly_activity": weekly_activity,
        "module_progress": [
            {
                "id": r["id"],
                "order_index": r["order_index"],
                "title": r["title"],
                "total_lessons": int(r["total_lessons"]),
                "completed_lessons": int(r["completed_lessons"] or 0),
                "pct": int(((r["completed_lessons"] or 0) / max(1, r["total_lessons"])) * 100),
            }
            for r in module_progress
        ],
        "recent_badges": [dict(b) for b in badges[:4]],
    }


@router.post("/lessons/{lesson_id}/save-code")
def save_lesson_code(
    lesson_id: str,
    payload: SaveCodeRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, bool]:
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM lessons WHERE id = ?", (lesson_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Lesson not found.")
        conn.execute(
            """
            INSERT INTO lesson_progress (user_id, lesson_id, status, saved_code, updated_at)
            VALUES (?, ?, 'in_progress', ?, datetime('now'))
            ON CONFLICT(user_id, lesson_id) DO UPDATE SET
                saved_code = excluded.saved_code,
                status = CASE WHEN lesson_progress.status = 'completed' THEN 'completed' ELSE 'in_progress' END,
                updated_at = datetime('now')
            """,
            (user["id"], lesson_id, payload.code),
        )
        conn.execute(
            "UPDATE user_profiles SET last_lesson_id = ?, updated_at = datetime('now') WHERE user_id = ?",
            (lesson_id, user["id"]),
        )
    return {"ok": True}


@router.post("/lessons/{lesson_id}/practice")
def complete_practice(
    lesson_id: str,
    payload: PracticeCompleteRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        lesson = conn.execute("SELECT id FROM lessons WHERE id = ?", (lesson_id,)).fetchone()
        if not lesson:
            raise HTTPException(status_code=404, detail="Lesson not found.")
        existing = conn.execute(
            "SELECT practice_completed, status FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user["id"], lesson_id),
        ).fetchone()
        first_time = not existing or int(existing["practice_completed"]) == 0
        conn.execute(
            """
            INSERT INTO lesson_progress (user_id, lesson_id, status, practice_completed, saved_code, updated_at)
            VALUES (?, ?, 'in_progress', 1, ?, datetime('now'))
            ON CONFLICT(user_id, lesson_id) DO UPDATE SET
                practice_completed = 1,
                saved_code = COALESCE(NULLIF(excluded.saved_code, ''), lesson_progress.saved_code),
                updated_at = datetime('now')
            """,
            (user["id"], lesson_id, payload.code),
        )
        xp_awarded = 20 if first_time else 0
        new_badges = record_activity(conn, user["id"], xp_delta=xp_awarded, minutes_delta=2, lessons_delta=0)
    return {"ok": True, "xp_awarded": xp_awarded, "new_badges": new_badges}


@router.post("/lessons/{lesson_id}/complete")
def complete_lesson(
    lesson_id: str,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        lesson = conn.execute("SELECT id, xp_reward FROM lessons WHERE id = ?", (lesson_id,)).fetchone()
        if not lesson:
            raise HTTPException(status_code=404, detail="Lesson not found.")
        existing = conn.execute(
            "SELECT status, practice_completed, quiz_passed FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user["id"], lesson_id),
        ).fetchone()
        if not existing or (not existing["practice_completed"] and not existing["quiz_passed"]):
            raise HTTPException(
                status_code=400,
                detail="Please complete the practice exercise or pass the lesson quiz before marking this lesson complete.",
            )
        already_done = existing and existing["status"] == "completed"
        conn.execute(
            """
            UPDATE lesson_progress
            SET status = 'completed',
                completed_at = COALESCE(completed_at, datetime('now')),
                updated_at = datetime('now')
            WHERE user_id = ? AND lesson_id = ?
            """,
            (user["id"], lesson_id),
        )
        xp_awarded = int(lesson["xp_reward"]) if not already_done else 0
        lessons_delta = 1 if not already_done else 0
        new_badges = record_activity(
            conn,
            user["id"],
            xp_delta=xp_awarded,
            minutes_delta=5 if not already_done else 0,
            lessons_delta=lessons_delta,
        )
        next_lesson = _find_next_lesson(conn, user["id"], None)
        if next_lesson:
            conn.execute(
                "UPDATE user_profiles SET last_lesson_id = ? WHERE user_id = ?",
                (next_lesson["id"], user["id"]),
            )
    return {
        "ok": True,
        "already_completed": already_done,
        "xp_awarded": xp_awarded,
        "new_badges": new_badges,
        "next_lesson": next_lesson,
    }


@router.post("/time")
def log_learning_time(
    payload: RecordTimeRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        new_badges = record_activity(conn, user["id"], xp_delta=0, minutes_delta=payload.minutes, lessons_delta=0)
    return {"ok": True, "new_badges": new_badges}


@router.get("/achievements")
def get_achievements(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    with db_session() as conn:
        earned_rows = conn.execute(
            "SELECT badge_id, earned_at FROM user_achievements WHERE user_id = ?",
            (user["id"],),
        ).fetchall()
        earned_map = {r["badge_id"]: r["earned_at"] for r in earned_rows}

        completed_count = conn.execute(
            "SELECT COUNT(*) AS cnt FROM lesson_progress WHERE user_id = ? AND status = 'completed'",
            (user["id"],),
        ).fetchone()["cnt"]
        total_lessons = conn.execute("SELECT COUNT(*) AS cnt FROM lessons").fetchone()["cnt"]

    badges = [
        {
            "id": b["id"],
            "title": b["title"],
            "description": b["description"],
            "icon": b["icon"],
            "earned": b["id"] in earned_map,
            "earned_at": earned_map.get(b["id"]),
        }
        for b in BADGE_DEFINITIONS
    ]
    return {
        "xp": int(user["xp"]),
        "level": compute_level(int(user["xp"])),
        "tiers": LEVEL_TIERS,
        "current_streak": int(user["current_streak"]),
        "longest_streak": int(user["longest_streak"]),
        "completed_lessons": int(completed_count),
        "total_lessons": int(total_lessons),
        "badges": badges,
        "earned_count": len(earned_map),
        "total_badges": len(BADGE_DEFINITIONS),
    }
