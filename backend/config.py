"""Application configuration for Python Zero to Hero."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = Path(os.environ.get("PYHERO_DB_PATH", str(DATA_DIR / "pyhero.db")))
SECRET_KEY = os.environ.get(
    "PYHERO_SECRET_KEY",
    "pyhero-local-dev-secret-change-in-production-9f4c2a8b",
)
SESSION_COOKIE_NAME = "pyhero_session"
SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14  # 14 days
RESET_TOKEN_EXPIRY_SECONDS = 60 * 15  # 15 minutes

# Optional external LLM API keys for enhanced AI Tutor mode
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
