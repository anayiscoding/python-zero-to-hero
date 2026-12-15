"""Automated backend tests for Python Zero to Hero."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


@pytest.fixture()
def client(tmp_path: Path):
    os.environ["PYHERO_DB_PATH"] = str(tmp_path / "test_pyhero.db")
    # Re-import config/database modules cleanly for isolated temp DB
    import backend.config as cfg
    import backend.database as db
    from backend.app import create_app

    cfg.DB_PATH = tmp_path / "test_pyhero.db"
    db.DB_PATH = cfg.DB_PATH
    app = create_app()
    with TestClient(app) as tc:
        yield tc


def test_curriculum_has_all_10_modules_and_10_part_lessons(client: TestClient):
    res = client.get("/api/curriculum")
    assert res.status_code == 200
    data = res.json()
    assert len(data["modules"]) == 10
    assert data["total_lessons"] == 64

    required_fields = {
        "concept",
        "analogy",
        "syntax",
        "code_example",
        "line_by_line",
        "expected_output",
        "common_mistakes",
        "practice",
    }
    for mod in data["modules"]:
        for lesson_meta in mod["lessons"]:
            l_res = client.get(f"/api/curriculum/lessons/{lesson_meta['id']}")
            assert l_res.status_code == 200
            lesson = l_res.json()["lesson"]
            assert required_fields.issubset(lesson["content"].keys())
            assert len(lesson["quiz"]) >= 3


def test_auth_signup_login_password_reset_and_user_isolation(client: TestClient):
    # User A signs up
    s1 = client.post(
        "/api/auth/signup",
        json={"email": "alice@example.com", "name": "Alice", "password": "secret123"},
    )
    assert s1.status_code == 201
    assert s1.json()["user"]["name"] == "Alice"

    # User A completes practice on m1-l1 and completes lesson
    p1 = client.post("/api/progress/lessons/m1-l1/practice", json={"code": "print('Wake up')\nprint('Learn Python')"})
    assert p1.status_code == 200
    assert p1.json()["xp_awarded"] == 20

    c1 = client.post("/api/progress/lessons/m1-l1/complete")
    assert c1.status_code == 200
    assert c1.json()["xp_awarded"] == 50
    badge_ids = {b["id"] for b in c1.json()["new_badges"]}
    assert "first_line" in badge_ids

    # User A logs out
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/progress/dashboard").status_code == 401

    # User B signs up on separate session -> isolated progress (0 completed lessons)
    s2 = client.post(
        "/api/auth/signup",
        json={"email": "bob@example.com", "name": "Bob", "password": "bobpass123"},
    )
    assert s2.status_code == 201
    dash_b = client.get("/api/progress/dashboard").json()
    assert dash_b["welcome_name"] == "Bob"
    assert dash_b["completed_lessons_count"] == 0
    assert dash_b["xp"] == 0

    # Password reset flow for Alice
    client.post("/api/auth/logout")
    forgot = client.post("/api/auth/forgot-password", json={"email": "alice@example.com"})
    assert forgot.status_code == 200
    token = forgot.json()["reset_token"]
    reset = client.post("/api/auth/reset-password", json={"token": token, "new_password": "newpass999"})
    assert reset.status_code == 200

    # Old password fails, new password succeeds and preserves Alice's XP
    assert client.post("/api/auth/login", json={"email": "alice@example.com", "password": "secret123"}).status_code == 401
    login_ok = client.post("/api/auth/login", json={"email": "alice@example.com", "password": "newpass999"})
    assert login_ok.status_code == 200
    dash_a = client.get("/api/progress/dashboard").json()
    assert dash_a["completed_lessons_count"] == 1
    assert dash_a["xp"] == 70


def test_quiz_grading_practice_challenges_and_ai_tutor(client: TestClient):
    client.post(
        "/api/auth/signup",
        json={"email": "learner@example.com", "name": "Learner", "password": "password123"},
    )

    # Submit m1-l1 quiz with all correct answers
    q_res = client.post(
        "/api/quizzes/lessons/m1-l1/submit",
        json={"answers": {"m1-l1-q1": 1, "m1-l1-q2": 1, "m1-l1-q3": 1}},
    )
    assert q_res.status_code == 200
    q_data = q_res.json()
    assert q_data["score"] == 3
    assert q_data["percentage"] == 100
    assert q_data["passed"] is True

    # Practice zone challenge completion
    ch_list = client.get("/api/quizzes/practice-challenges").json()["challenges"]
    assert len(ch_list) >= 5
    ch_done = client.post(
        f"/api/quizzes/practice-challenges/{ch_list[0]['id']}/complete",
        json={"code": ch_list[0]["solution_code"]},
    )
    assert ch_done.status_code == 200
    assert ch_done.json()["xp_awarded"] == ch_list[0]["xp"]

    # AI Tutor response & history
    ask = client.post(
        "/api/tutor/ask",
        json={
            "message": "Why is my if statement failing? Please give a hint.",
            "code": "if x = 5\n    print(x)",
            "lesson_id": "m4-l1",
            "lesson_title": "if Statements",
        },
    )
    assert ask.status_code == 200
    assert "colon" in ask.json()["reply"].lower() or "==" in ask.json()["reply"]

    hist = client.get("/api/tutor/history").json()["messages"]
    assert len(hist) == 2

    # Profile update & achievements
    upd = client.put("/api/auth/profile", json={"theme": "dark", "daily_goal_minutes": 30})
    assert upd.status_code == 200
    assert upd.json()["user"]["theme"] == "dark"
    assert upd.json()["user"]["daily_goal_minutes"] == 30

    ach = client.get("/api/progress/achievements").json()
    assert ach["total_badges"] >= 10
