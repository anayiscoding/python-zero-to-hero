# Python Zero to Hero — Created by Anay Chavan

**Live Website:** [https://python-zero-to-hero-production.up.railway.app](https://python-zero-to-hero-production.up.railway.app)

A full-stack interactive Python learning platform designed for absolute beginners (zero coding experience required), featuring a 10-module / 64-lesson curriculum, sandboxed in-browser Python execution (WebAssembly Pyodide), interactive quizzes, gamification (XP, streaks, badges), personal progress dashboards, and a patient AI Python Tutor.

## Local Quick Start

```powershell
cd python_zero_to_hero
.\.venv\Scripts\python.exe run.py
```

Then open `http://localhost:8000` (or `http://127.0.0.1:8000`).

## Publishing to the World (Free Cloud Hosting)

This repository includes ready-to-deploy configuration files (`requirements.txt`, `Procfile`, `render.yaml`, `Dockerfile`).

### Option A: Publish on Render (Free Web Service)
1. Push the `python_zero_to_hero` folder to a GitHub repository.
2. Sign in at [render.com](https://render.com) and click **New + -> Blueprint** (or **Web Service**).
3. Connect your GitHub repo (`render.yaml` configures build, start command, health check `/api/health`, and `PYHERO_SECRET_KEY` automatically).
4. Click **Deploy** — you will receive a public `https://python-zero-to-hero-xxxx.onrender.com` URL!
   *(Tip: On Render's free tier, attach a persistent disk or switch `PYHERO_DB_PATH` to a persistent path/Postgres if you want user accounts preserved across service redeploys.)*

### Option B: Publish on Railway
1. Connect your GitHub repo on [railway.app](https://railway.app) (or install the Antigravity **Railway** plugin).
2. Add environment variable `PYHERO_SECRET_KEY` (any long random string) and mount a Volume at `/app/data` so SQLite persists across deploys.
3. Railway automatically uses `Procfile` (`uvicorn backend.app:app --host 0.0.0.0 --port $PORT`).

## Optional AI Tutor LLM Integration

Set either environment variable to power the AI Tutor with live LLM responses (falls back automatically to the built-in AST + concept pedagogical engine if unset):

```powershell
$env:GEMINI_API_KEY="your-key"
# or
$env:OPENAI_API_KEY="your-key"
```

## Running Backend Tests

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_api.py -v
```
