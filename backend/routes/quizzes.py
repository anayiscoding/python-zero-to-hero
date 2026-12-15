"""Quiz grading, quiz history, and Practice Zone coding challenges."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..curriculum_data import PRACTICE_CHALLENGES
from ..database import db_session
from ..gamification import record_activity
from ..security import get_current_user, get_optional_user

router = APIRouter(prefix="/api/quizzes", tags=["quizzes"])


class QuizSubmitRequest(BaseModel):
    answers: dict[str, Any] = Field(default_factory=dict)


class ChallengeCompleteRequest(BaseModel):
    code: str = Field(..., max_length=30000)


@router.post("/lessons/{lesson_id}/submit")
def submit_quiz(
    lesson_id: str,
    payload: QuizSubmitRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Grade a lesson quiz, store attempt history, and award XP/badges if passed."""
    with db_session() as conn:
        lesson = conn.execute(
            "SELECT id, xp_reward, quiz_json FROM lessons WHERE id = ?",
            (lesson_id,),
        ).fetchone()
        if not lesson:
            raise HTTPException(status_code=404, detail="Lesson not found.")

        questions = json.loads(lesson["quiz_json"])
        results: list[dict[str, Any]] = []
        correct_count = 0

        for q in questions:
            qid = q["id"]
            user_ans = payload.answers.get(qid)
            if q["type"] == "fill_blank":
                expected_text = str(q["answer"]).strip()
                given_text = str(user_ans or "").strip()
                is_correct = given_text.lower() == expected_text.lower() or (
                    expected_text.strip("'\"") == given_text.strip("'\"") and len(given_text) > 0
                )
                correct_display = expected_text
            else:
                expected_idx = int(q["correct_index"])
                try:
                    given_idx = int(user_ans) if user_ans is not None else -1
                except (TypeError, ValueError):
                    given_idx = -1
                is_correct = given_idx == expected_idx
                options = q.get("options") or []
                correct_display = options[expected_idx] if 0 <= expected_idx < len(options) else str(expected_idx)

            if is_correct:
                correct_count += 1

            results.append(
                {
                    "id": qid,
                    "correct": is_correct,
                    "correct_answer": correct_display,
                    "explanation": q["explanation"],
                }
            )

        total = max(1, len(questions))
        percentage = int(round((correct_count / total) * 100))
        passed = percentage >= 60

        conn.execute(
            """
            INSERT INTO quiz_attempts (user_id, lesson_id, score, total_questions, percentage, passed, answers_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user["id"], lesson_id, correct_count, len(questions), percentage, 1 if passed else 0, json.dumps(payload.answers)),
        )

        existing = conn.execute(
            "SELECT status, practice_completed, quiz_passed, best_quiz_score FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user["id"], lesson_id),
        ).fetchone()

        best_score = max(percentage, int(existing["best_quiz_score"]) if existing else 0)
        first_pass = passed and (not existing or int(existing["quiz_passed"]) == 0)

        conn.execute(
            """
            INSERT INTO lesson_progress (user_id, lesson_id, status, quiz_passed, best_quiz_score, updated_at)
            VALUES (?, ?, 'in_progress', ?, ?, datetime('now'))
            ON CONFLICT(user_id, lesson_id) DO UPDATE SET
                quiz_passed = CASE WHEN lesson_progress.quiz_passed = 1 THEN 1 ELSE excluded.quiz_passed END,
                best_quiz_score = MAX(lesson_progress.best_quiz_score, excluded.best_quiz_score),
                updated_at = datetime('now')
            """,
            (user["id"], lesson_id, 1 if passed else 0, best_score),
        )

        xp_awarded = 30 if first_pass else (5 if passed else 0)
        new_badges = record_activity(conn, user["id"], xp_delta=xp_awarded, minutes_delta=2, lessons_delta=0)

    return {
        "score": correct_count,
        "total": len(questions),
        "percentage": percentage,
        "passed": passed,
        "results": results,
        "xp_awarded": xp_awarded,
        "new_badges": new_badges,
    }


@router.get("/history")
def get_quiz_history(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT qa.id, qa.lesson_id, qa.score, qa.total_questions, qa.percentage, qa.passed, qa.created_at,
                   l.title AS lesson_title, m.title AS module_title
            FROM quiz_attempts qa
            JOIN lessons l ON l.id = qa.lesson_id
            JOIN modules m ON m.id = l.module_id
            WHERE qa.user_id = ?
            ORDER BY qa.created_at DESC, qa.id DESC
            LIMIT 30
            """,
            (user["id"],),
        ).fetchall()
    return {"attempts": [dict(r) for r in rows]}


@router.get("/practice-challenges")
def list_practice_challenges(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    completed_map: dict[str, dict[str, Any]] = {}
    if user:
        with db_session() as conn:
            rows = conn.execute(
                "SELECT challenge_id, passed, code, attempts FROM practice_submissions WHERE user_id = ?",
                (user["id"],),
            ).fetchall()
            completed_map = {r["challenge_id"]: dict(r) for r in rows}

    items = []
    for ch in PRACTICE_CHALLENGES:
        sub = completed_map.get(ch["id"], {})
        items.append(
            {
                **ch,
                "passed": bool(sub.get("passed", 0)),
                "saved_code": sub.get("code") or ch["starter_code"],
                "attempts": int(sub.get("attempts", 0)),
            }
        )
    return {"challenges": items}


@router.post("/practice-challenges/{challenge_id}/complete")
def complete_practice_challenge(
    challenge_id: str,
    payload: ChallengeCompleteRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    challenge = next((c for c in PRACTICE_CHALLENGES if c["id"] == challenge_id), None)
    if not challenge:
        raise HTTPException(status_code=404, detail="Challenge not found.")

    with db_session() as conn:
        existing = conn.execute(
            "SELECT passed FROM practice_submissions WHERE user_id = ? AND challenge_id = ?",
            (user["id"], challenge_id),
        ).fetchone()
        first_pass = not existing or int(existing["passed"]) == 0
        conn.execute(
            """
            INSERT INTO practice_submissions (user_id, challenge_id, passed, code, attempts, updated_at)
            VALUES (?, ?, 1, ?, 1, datetime('now'))
            ON CONFLICT(user_id, challenge_id) DO UPDATE SET
                passed = 1,
                code = excluded.code,
                attempts = practice_submissions.attempts + 1,
                updated_at = datetime('now')
            """,
            (user["id"], challenge_id, payload.code),
        )
        xp_awarded = int(challenge["xp"]) if first_pass else 0
        new_badges = record_activity(conn, user["id"], xp_delta=xp_awarded, minutes_delta=3, lessons_delta=0)
    return {"ok": True, "xp_awarded": xp_awarded, "new_badges": new_badges}
