"""XP, levels, daily streaks, and achievement badge evaluation."""

from __future__ import annotations

import sqlite3
from datetime import date, timedelta
from typing import Any

from .curriculum_data import BADGE_DEFINITIONS, LEVEL_TIERS


def compute_level(xp: int) -> dict[str, Any]:
    """Return current level tier and progress towards next tier."""
    current = LEVEL_TIERS[0]
    next_tier = None
    for idx, tier in enumerate(LEVEL_TIERS):
        if xp >= tier["min_xp"]:
            current = tier
            next_tier = LEVEL_TIERS[idx + 1] if idx + 1 < len(LEVEL_TIERS) else None
    if next_tier:
        span = max(1, next_tier["min_xp"] - current["min_xp"])
        pct = min(100, int(((xp - current["min_xp"]) / span) * 100))
        xp_to_next = max(0, next_tier["min_xp"] - xp)
    else:
        pct = 100
        xp_to_next = 0
    return {
        "name": current["name"],
        "description": current["description"],
        "xp": xp,
        "next_level": next_tier["name"] if next_tier else None,
        "xp_to_next": xp_to_next,
        "progress_pct": pct,
    }


def record_activity(
    conn: sqlite3.Connection,
    user_id: int,
    xp_delta: int = 0,
    minutes_delta: int = 0,
    lessons_delta: int = 0,
) -> list[dict[str, Any]]:
    """Update user XP, level, streak, daily_activity, and return newly unlocked badges."""
    today_obj = date.today()
    today_str = today_obj.isoformat()
    yesterday_str = (today_obj - timedelta(days=1)).isoformat()

    profile = conn.execute(
        "SELECT xp, current_streak, longest_streak, last_active_date FROM user_profiles WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    if not profile:
        return []

    new_xp = int(profile["xp"]) + max(0, xp_delta)
    level_info = compute_level(new_xp)

    last_active = profile["last_active_date"]
    streak = int(profile["current_streak"])
    if last_active == today_str:
        new_streak = max(1, streak)
    elif last_active == yesterday_str:
        new_streak = streak + 1
    else:
        new_streak = 1

    longest = max(int(profile["longest_streak"]), new_streak)

    conn.execute(
        """
        UPDATE user_profiles
        SET xp = ?,
            level_name = ?,
            current_streak = ?,
            longest_streak = ?,
            last_active_date = ?,
            total_learning_seconds = total_learning_seconds + ?,
            updated_at = datetime('now')
        WHERE user_id = ?
        """,
        (new_xp, level_info["name"], new_streak, longest, today_str, max(0, minutes_delta) * 60, user_id),
    )

    conn.execute(
        """
        INSERT INTO daily_activity (user_id, activity_date, minutes_spent, lessons_completed, xp_earned)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id, activity_date) DO UPDATE SET
            minutes_spent = minutes_spent + excluded.minutes_spent,
            lessons_completed = lessons_completed + excluded.lessons_completed,
            xp_earned = xp_earned + excluded.xp_earned
        """,
        (user_id, today_str, max(0, minutes_delta), max(0, lessons_delta), max(0, xp_delta)),
    )

    return evaluate_badges(conn, user_id, new_streak)


def evaluate_badges(conn: sqlite3.Connection, user_id: int, current_streak: int | None = None) -> list[dict[str, Any]]:
    """Check and grant any newly earned badges for the user."""
    if current_streak is None:
        row = conn.execute("SELECT current_streak FROM user_profiles WHERE user_id = ?", (user_id,)).fetchone()
        current_streak = int(row["current_streak"]) if row else 0

    completed_lessons = conn.execute(
        "SELECT lesson_id FROM lesson_progress WHERE user_id = ? AND status = 'completed'",
        (user_id,),
    ).fetchall()
    completed_ids = {r["lesson_id"] for r in completed_lessons}

    module_lessons_rows = conn.execute("SELECT id, module_id FROM lessons").fetchall()
    module_map: dict[str, set[str]] = {}
    for row in module_lessons_rows:
        module_map.setdefault(row["module_id"], set()).add(row["id"])

    completed_modules = {
        mod_id for mod_id, l_ids in module_map.items() if l_ids and l_ids.issubset(completed_ids)
    }

    perfect_quizzes_row = conn.execute(
        "SELECT COUNT(DISTINCT lesson_id) AS cnt FROM quiz_attempts WHERE user_id = ? AND percentage = 100",
        (user_id,),
    ).fetchone()
    perfect_quizzes = int(perfect_quizzes_row["cnt"]) if perfect_quizzes_row else 0

    existing_rows = conn.execute(
        "SELECT badge_id FROM user_achievements WHERE user_id = ?",
        (user_id,),
    ).fetchall()
    existing_ids = {r["badge_id"] for r in existing_rows}

    newly_earned: list[dict[str, Any]] = []
    for badge in BADGE_DEFINITIONS:
        if badge["id"] in existing_ids:
            continue
        rule = badge["rule"]
        unlocked = False
        if rule == "lessons_completed >= 1":
            unlocked = len(completed_ids) >= 1
        elif rule.startswith("module_complete:"):
            target_mod = rule.split(":", 1)[1]
            unlocked = target_mod in completed_modules
        elif rule == "perfect_quizzes >= 3":
            unlocked = perfect_quizzes >= 3
        elif rule == "streak >= 3":
            unlocked = current_streak >= 3
        elif rule == "beginner_modules_complete":
            unlocked = {"m1", "m2", "m3", "m4", "m5"}.issubset(completed_modules)
        elif rule == "all_modules_complete":
            unlocked = len(module_map) > 0 and set(module_map.keys()).issubset(completed_modules)

        if unlocked:
            conn.execute(
                """
                INSERT INTO user_achievements (user_id, badge_id, title, description, icon)
                VALUES (?, ?, ?, ?, ?)
                """,
                (user_id, badge["id"], badge["title"], badge["description"], badge["icon"]),
            )
            newly_earned.append(
                {
                    "id": badge["id"],
                    "title": badge["title"],
                    "description": badge["description"],
                    "icon": badge["icon"],
                }
            )
    return newly_earned
