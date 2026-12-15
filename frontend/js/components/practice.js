/**
 * Practice Zone — Coding Challenges + Quiz Attempt History.
 */

import { api } from '../api.js';
import { mountPythonEditor } from '../editor.js';
import { escapeHtml, navigate, notify, showToast, state } from '../state.js';

export async function renderPracticeZone(root) {
  root.innerHTML = `<div class="card"><p class="muted">Loading Practice Zone...</p></div>`;

  let challengesData;
  let historyData = { attempts: [] };
  try {
    challengesData = await api.getPracticeChallenges();
    if (state.user) {
      historyData = await api.getQuizHistory();
    }
  } catch (err) {
    root.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    return;
  }

  const challenges = challengesData.challenges;
  let selectedId = challenges[0]?.id;
  let editorCtrl = null;

  function render() {
    const active = challenges.find((c) => c.id === selectedId) || challenges[0];

    root.innerHTML = `
      <div style="margin-bottom:20px;">
        <h1 style="margin:0 0 4px;">Practice Zone</h1>
        <p class="muted" style="margin:0;">Sharpen your Python skills with hands-on coding challenges and review your past quiz scores.</p>
      </div>

      <div class="grid grid-3" style="margin-bottom:22px;align-items:start;">
        <div class="card" style="grid-column:span 1;">
          <h3 class="card-title">Coding Challenges</h3>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
            ${challenges.map((ch) => `
              <button class="nav-item ${ch.id === active.id ? 'active' : ''}" data-ch="${escapeHtml(ch.id)}" style="justify-content:space-between;border:1px solid var(--border);">
                <span>${ch.passed ? '&#10003; ' : ''}${escapeHtml(ch.title)}</span>
                <span class="badge ${ch.passed ? 'badge-done' : 'badge-beginner'}">+${ch.xp} XP</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="card" style="grid-column:span 2;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <div>
              <span class="badge badge-intermediate">${escapeHtml(active.difficulty)} &bull; ${escapeHtml(active.module)}</span>
              <h2 style="margin:6px 0 0;">${escapeHtml(active.title)}</h2>
            </div>
            <span class="badge ${active.passed ? 'badge-done' : 'badge-advanced'}" id="ch-status-badge">
              ${active.passed ? '&#10003; Solved' : `Reward: +${active.xp} XP`}
            </span>
          </div>

          <p style="margin:0 0 12px;">${escapeHtml(active.description)}</p>
          <div style="display:flex;gap:8px;margin-bottom:12px;">
            <button class="btn btn-secondary btn-sm" id="ch-hint-btn">Show Hint</button>
            <button class="btn btn-ghost btn-sm" id="ch-sol-btn">Load Solution</button>
          </div>
          <div id="ch-hint-box" class="alert alert-success" style="display:none;"></div>
          <div id="ch-editor-mount"></div>
          <div id="ch-feedback" style="margin-top:10px;"></div>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 class="card-title" style="margin:0;">Your Recent Quiz History</h3>
          <button class="btn btn-secondary btn-sm" id="go-roadmap-quizzes">Take More Lesson Quizzes</button>
        </div>
        ${!state.user ? `
          <p class="muted">Log in to save your challenge solutions and view your quiz score history.</p>
        ` : historyData.attempts.length === 0 ? `
          <p class="muted">No quiz attempts yet. Open any lesson and take its quiz to see your progress here!</p>
        ` : `
          <div style="display:grid;gap:8px;">
            ${historyData.attempts.map((a) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:var(--surface-alt);flex-wrap:wrap;gap:8px;">
                <div>
                  <strong>${escapeHtml(a.lesson_title)}</strong>
                  <span class="muted" style="font-size:0.82rem;"> &bull; ${escapeHtml(a.module_title)}</span>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="badge ${a.passed ? 'badge-done' : 'badge-advanced'}">${a.score}/${a.total_questions} (${a.percentage}%)</span>
                  <button class="btn btn-secondary btn-sm" data-retry-lesson="${escapeHtml(a.lesson_id)}">Retry</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;

    root.querySelectorAll('[data-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedId = btn.getAttribute('data-ch');
        render();
      });
    });

    root.querySelector('#go-roadmap-quizzes').addEventListener('click', () => navigate('/roadmap'));
    root.querySelectorAll('[data-retry-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/lesson/${btn.getAttribute('data-retry-lesson')}`));
    });

    const hintBox = root.querySelector('#ch-hint-box');
    root.querySelector('#ch-hint-btn').addEventListener('click', () => {
      hintBox.style.display = hintBox.style.display === 'block' ? 'none' : 'block';
      hintBox.textContent = `Hint: ${active.hint}`;
    });
    root.querySelector('#ch-sol-btn').addEventListener('click', () => {
      if (editorCtrl) editorCtrl.setCode(active.solution_code);
    });

    if (editorCtrl) editorCtrl.destroy();
    const feedback = root.querySelector('#ch-feedback');
    editorCtrl = mountPythonEditor(root.querySelector('#ch-editor-mount'), {
      title: `Challenge: ${active.title}`,
      initialCode: active.saved_code || active.starter_code,
      resetCode: active.starter_code,
      onAskTutor: (code, err) => {
        state.drawerContext = { lessonId: null, lessonTitle: active.title, code, errorText: err };
        state.drawerOpen = true;
        notify();
      },
      onRunResult: async (res, code) => {
        if (!res.ok) {
          feedback.innerHTML = `<div class="alert alert-error">Fix the error above and run again!</div>`;
          return;
        }
        const matched = (active.expected_stdout_contains || []).every((s) => res.stdout.includes(s));
        if (matched) {
          feedback.innerHTML = `<div class="alert alert-success">&#10003; Challenge Solved!</div>`;
          active.passed = true;
          active.saved_code = code;
          if (state.user) {
            try {
              const resp = await api.completeChallenge(active.id, code);
              const badge = root.querySelector('#ch-status-badge');
              badge.className = 'badge badge-done';
              badge.innerHTML = '&#10003; Solved';
              if (resp.xp_awarded > 0) {
                state.user.xp += resp.xp_awarded;
                showToast(`Challenge solved! +${resp.xp_awarded} XP!`, 'success');
                notify();
              }
            } catch {}
          }
        } else {
          feedback.innerHTML = `<div class="alert alert-error">Almost there! Expected output to contain: <code>${escapeHtml((active.expected_stdout_contains || []).join(', '))}</code></div>`;
        }
      },
    });
  }

  render();
  return () => {
    if (editorCtrl) editorCtrl.destroy();
  };
}
