/**
 * Landing Page with live interactive Python preview.
 */

import { mountPythonEditor } from '../editor.js';
import { navigate, setTheme } from '../state.js';

export function renderLanding(root) {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  root.innerHTML = `
    <div style="min-height:100vh;background:var(--bg);">
      <nav class="landing-nav">
        <div class="brand" style="padding:0;" data-nav="/">
          <div class="brand-badge">Py</div>
          <span>Python Zero to Hero</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="btn btn-ghost btn-sm" id="landing-theme-btn">${isDark ? 'Light Mode' : 'Dark Mode'}</button>
          <button class="btn btn-secondary btn-sm" id="landing-login-btn">Log In</button>
          <button class="btn btn-primary btn-sm" id="landing-signup-btn">Start Free</button>
        </div>
      </nav>

      <section class="hero">
        <div>
          <span class="badge badge-intermediate">100% Beginner Friendly &bull; Zero Coding Experience Needed</span>
          <h1>Learn Python from <span class="hero-highlight">Zero to Hero</span> — Step by Step.</h1>
          <p class="muted" style="font-size:0.92rem;font-weight:600;margin:-6px 0 14px;">
            Created by <span style="color:var(--primary);">Anay Chavan</span>
          </p>
          <p>
            Never written a single line of code? You're in the right place. Every lesson explains ideas in simple English,
            uses real-life analogies, lets you run real Python in your browser, and gives you a patient 24/7 AI tutor.
          </p>
          <div class="hero-actions">
            <button class="btn btn-primary" id="hero-start-btn">Create Free Account & Start Module 1</button>
            <button class="btn btn-secondary" id="hero-roadmap-btn">Explore All 10 Modules</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:18px;margin-top:24px;font-size:0.9rem;color:var(--text-muted);">
            <span>&#10003; 64 Guided Lessons</span>
            <span>&#10003; 10 Structured Modules</span>
            <span>&#10003; 7 Real Mini-Projects</span>
            <span>&#10003; Sandboxed Live Editor</span>
          </div>
        </div>

        <div>
          <div id="landing-demo-editor"></div>
          <p class="muted" style="font-size:0.84rem;margin-top:8px;">
            Try changing the text or numbers above and click <strong>Run Code</strong> — real Python runs safely right in your browser!
          </p>
        </div>
      </section>

      <section class="section-wrap">
        <h2 style="text-align:center;margin-bottom:8px;">Built like your personal 24/7 Python tutor</h2>
        <p class="muted" style="text-align:center;max-width:620px;margin:0 auto 28px;">
          No confusing jargon. No wall of textbook theory. Just clear explanations, interactive practice, and instant feedback.
        </p>

        <div class="grid grid-3">
          <div class="card">
            <div class="step-chip">Simple English</div>
            <h3 class="card-title">10-Step Teaching Format</h3>
            <p class="muted">Every lesson covers Concept, Analogy, Syntax, Line-by-Line Walkthrough, Common Mistakes, Practice, and Quiz.</p>
          </div>
          <div class="card">
            <div class="step-chip">Instant Feedback</div>
            <h3 class="card-title">Interactive Python Sandbox</h3>
            <p class="muted">Write, edit, reset, and run real Python code directly on every lesson page with beginner-friendly error tips.</p>
          </div>
          <div class="card">
            <div class="step-chip">Stay Motivated</div>
            <h3 class="card-title">XP, Streaks & AI Tutor</h3>
            <p class="muted">Earn XP, unlock badges, track daily goals, resume from your exact lesson, and ask your patient AI tutor anytime.</p>
          </div>
        </div>
      </section>

      <footer style="border-top:1px solid var(--border);padding:22px 24px;text-align:center;color:var(--text-muted);font-size:0.9rem;">
        Python Zero to Hero &bull; Made by <strong>Anay Chavan</strong>
      </footer>
    </div>
  `;

  mountPythonEditor(root.querySelector('#landing-demo-editor'), {
    title: 'Try Python Live Right Here!',
    initialCode: "name = 'Future Python Hero'\nprint('Hello,', name)\nprint('2 + 3 * 4 =', 2 + 3 * 4)",
  });

  root.querySelector('#landing-theme-btn').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    setTheme(next);
    renderLanding(root);
  });
  root.querySelector('#landing-login-btn').addEventListener('click', () => navigate('/login'));
  root.querySelector('#landing-signup-btn').addEventListener('click', () => navigate('/signup'));
  root.querySelector('#hero-start-btn').addEventListener('click', () => navigate('/signup'));
  root.querySelector('#hero-roadmap-btn').addEventListener('click', () => navigate('/roadmap'));
}
