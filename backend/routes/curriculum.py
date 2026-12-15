"""Curriculum roadmap and lesson content routes."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from ..database import db_session
from ..security import get_optional_user

router = APIRouter(prefix="/api/curriculum", tags=["curriculum"])


@router.get("")
def get_curriculum(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    """Return all 10 modules and their lessons, enriched with user progress when logged in."""
    with db_session() as conn:
        modules = conn.execute(
            "SELECT id, order_index, title, description, difficulty, badge_name, icon FROM modules ORDER BY order_index"
        ).fetchall()
        lessons = conn.execute(
            "SELECT id, module_id, order_index, title, estimated_minutes, xp_reward FROM lessons ORDER BY module_id, order_index"
        ).fetchall()

        progress_map: dict[str, dict[str, Any]] = {}
        if user:
            prog_rows = conn.execute(
                """
                SELECT lesson_id, status, practice_completed, quiz_passed, best_quiz_score
                FROM lesson_progress
                WHERE user_id = ?
                """,
                (user["id"],),
            ).fetchall()
            progress_map = {r["lesson_id"]: dict(r) for r in prog_rows}

    lessons_by_mod: dict[str, list[dict[str, Any]]] = {}
    ordered_lesson_ids: list[str] = []
    mod_order_map = {m["id"]: m["order_index"] for m in modules}

    sorted_lessons = sorted(lessons, key=lambda l: (mod_order_map.get(l["module_id"], 999), l["order_index"]))
    for l in sorted_lessons:
        ordered_lesson_ids.append(l["id"])
        prog = progress_map.get(l["id"], {})
        lessons_by_mod.setdefault(l["module_id"], []).append(
            {
                "id": l["id"],
                "module_id": l["module_id"],
                "order_index": l["order_index"],
                "title": l["title"],
                "estimated_minutes": l["estimated_minutes"],
                "xp_reward": l["xp_reward"],
                "status": prog.get("status", "not_started"),
                "practice_completed": bool(prog.get("practice_completed", 0)),
                "quiz_passed": bool(prog.get("quiz_passed", 0)),
                "best_quiz_score": int(prog.get("best_quiz_score", 0)),
            }
        )

    result_modules: list[dict[str, Any]] = []
    for m in modules:
        mod_lessons = lessons_by_mod.get(m["id"], [])
        done_count = sum(1 for item in mod_lessons if item["status"] == "completed")
        total_count = len(mod_lessons)
        result_modules.append(
            {
                "id": m["id"],
                "order_index": m["order_index"],
                "title": m["title"],
                "description": m["description"],
                "difficulty": m["difficulty"],
                "badge_name": m["badge_name"],
                "icon": m["icon"],
                "completed_lessons": done_count,
                "total_lessons": total_count,
                "completion_pct": int((done_count / total_count) * 100) if total_count else 0,
                "lessons": mod_lessons,
            }
        )

    next_lesson_id = ordered_lesson_ids[0] if ordered_lesson_ids else "m1-l1"
    if user:
        last_id = user.get("last_lesson_id")
        if last_id and progress_map.get(last_id, {}).get("status") != "completed":
            next_lesson_id = last_id
        else:
            for lid in ordered_lesson_ids:
                if progress_map.get(lid, {}).get("status") != "completed":
                    next_lesson_id = lid
                    break

    return {
        "modules": result_modules,
        "total_lessons": len(ordered_lesson_ids),
        "next_lesson_id": next_lesson_id,
    }


@router.get("/lessons/{lesson_id}")
def get_lesson(lesson_id: str, user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    """Return full 10-step structured lesson content, quiz questions (without answers), and navigation."""
    with db_session() as conn:
        lesson = conn.execute(
            """
            SELECT l.id, l.module_id, l.order_index, l.title, l.estimated_minutes, l.xp_reward,
                   l.content_json, l.quiz_json,
                   m.title AS module_title, m.order_index AS module_order, m.difficulty
            FROM lessons l
            JOIN modules m ON m.id = l.module_id
            WHERE l.id = ?
            """,
            (lesson_id,),
        ).fetchone()
        if not lesson:
            raise HTTPException(status_code=404, detail="Lesson not found.")

        all_lessons = conn.execute(
            """
            SELECT l.id, l.title
            FROM lessons l
            JOIN modules m ON m.id = l.module_id
            ORDER BY m.order_index, l.order_index
            """
        ).fetchall()

        user_progress = {
            "status": "not_started",
            "practice_completed": False,
            "quiz_passed": False,
            "best_quiz_score": 0,
            "saved_code": None,
        }
        if user:
            prog = conn.execute(
                """
                SELECT status, practice_completed, quiz_passed, best_quiz_score, saved_code
                FROM lesson_progress
                WHERE user_id = ? AND lesson_id = ?
                """,
                (user["id"], lesson_id),
            ).fetchone()
            if prog:
                user_progress = {
                    "status": prog["status"],
                    "practice_completed": bool(prog["practice_completed"]),
                    "quiz_passed": bool(prog["quiz_passed"]),
                    "best_quiz_score": int(prog["best_quiz_score"]),
                    "saved_code": prog["saved_code"],
                }
            # Remember where the learner stopped
            conn.execute(
                "UPDATE user_profiles SET last_lesson_id = ?, updated_at = datetime('now') WHERE user_id = ?",
                (lesson_id, user["id"]),
            )

    ids = [r["id"] for r in all_lessons]
    idx = ids.index(lesson_id)
    prev_lesson = dict(all_lessons[idx - 1]) if idx > 0 else None
    next_lesson = dict(all_lessons[idx + 1]) if idx + 1 < len(ids) else None

    content = json.loads(lesson["content_json"])
    raw_quiz = json.loads(lesson["quiz_json"])
    sanitized_quiz = [
        {
            "id": q["id"],
            "type": q["type"],
            "question": q["question"],
            "code": q.get("code"),
            "options": q.get("options"),
        }
        for q in raw_quiz
    ]

    return {
        "lesson": {
            "id": lesson["id"],
            "module_id": lesson["module_id"],
            "module_title": lesson["module_title"],
            "module_order": lesson["module_order"],
            "difficulty": lesson["difficulty"],
            "order_index": lesson["order_index"],
            "title": lesson["title"],
            "estimated_minutes": lesson["estimated_minutes"],
            "xp_reward": lesson["xp_reward"],
            "content": content,
            "quiz": sanitized_quiz,
        },
        "progress": user_progress,
        "prev_lesson": prev_lesson,
        "next_lesson": next_lesson,
    }
