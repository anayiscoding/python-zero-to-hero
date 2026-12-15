/**
 * Course Roadmap Page — displays all 10 Python modules and all 64 lessons.
 */

import { api } from '../api.js';
import { escapeHtml, navigate, state } from '../state.js';

export async function renderRoadmap(root) {
  root.innerHTML = `<div class="card"><p class="muted">Loading full Python curriculum...</p></div>`;

  let data;
  try {
    data = await api.getCurriculum();
    state.curriculum = data;
  } catch (err) {
    root.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    return;
  }

  let difficultyFilter = 'all';

  function render() {
    const filtered = difficultyFilter === 'all'
      ? data.modules
      : data.modules.filter((m) => m.difficulty.toLowerCase() === difficultyFilter);

    root.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;margin-bottom:20px;">
        <div>
          <h1 style="margin:0 0 4px;">Python Learning Roadmap</h1>
          <p class="muted" style="margin:0;">10 structured modules &bull; ${data.total_lessons} interactive lessons from zero to intermediate.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${['all', 'beginner', 'intermediate'].map((f) => `
            <button class="btn btn-sm ${difficultyFilter === f ? 'btn-primary' : 'btn-secondary'}" data-filter="${f}">
              ${f === 'all' ? 'All Modules' : f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          `).join('')}
          <button class="btn btn-success btn-sm" id="roadmap-resume-btn">Resume Next Lesson &rarr;</button>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:18px;">
        ${filtered.map((mod) => `
          <div class="card">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                  <span class="badge ${mod.difficulty === 'Beginner' ? 'badge-beginner' : 'badge-intermediate'}">${escapeHtml(mod.difficulty)}</span>
                  <span class="muted" style="font-size:0.82rem;">Module ${mod.order_index} &bull; Badge: ${escapeHtml(mod.badge_name)}</span>
                </div>
                <h2 style="margin:0;font-size:1.22rem;">${escapeHtml(mod.title)}</h2>
                <p class="muted" style="margin:4px 0 0;font-size:0.9rem;">${escapeHtml(mod.description)}</p>
              </div>
              <div style="min-width:170px;">
                <div style="display:flex;justify-content:space-between;font-size:0.82rem;font-weight:700;margin-bottom:5px;">
                  <span>${mod.completed_lessons}/${mod.total_lessons} completed</span>
                  <span>${mod.completion_pct}%</span>
                </div>
                <div class="progress-track"><div class="progress-fill ${mod.completion_pct === 100 ? 'success' : ''}" style="width:${mod.completion_pct}%;"></div></div>
              </div>
            </div>

            <div class="grid grid-2" style="margin-top:14px;">
              ${mod.lessons.map((l) => {
                const isDone = l.status === 'completed';
                const inProg = l.status === 'in_progress';
                return `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;border:1px solid ${isDone ? 'var(--success)' : 'var(--border)'};border-radius:10px;background:var(--bg);">
                    <div>
                      <div style="font-weight:600;font-size:0.93rem;">
                        ${isDone ? '<span style="color:var(--success);">&#10003;</span> ' : ''}${mod.order_index}.${l.order_index} ${escapeHtml(l.title)}
                      </div>
                      <div class="muted" style="font-size:0.78rem;">
                        ~${l.estimated_minutes} min &bull; +${l.xp_reward} XP
                        ${l.best_quiz_score > 0 ? ` &bull; Best Quiz: ${l.best_quiz_score}%` : ''}
                        ${inProg ? ' &bull; In progress' : ''}
                      </div>
                    </div>
                    <button class="btn btn-sm ${isDone ? 'btn-secondary' : 'btn-primary'}" data-lesson="${escapeHtml(l.id)}">
                      ${isDone ? 'Review' : (inProg ? 'Continue' : 'Start')}
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `;

    root.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        difficultyFilter = btn.getAttribute('data-filter');
        render();
      });
    });

    root.querySelector('#roadmap-resume-btn').addEventListener('click', () => {
      navigate(`/lesson/${data.next_lesson_id}`);
    });

    root.querySelectorAll('[data-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/lesson/${btn.getAttribute('data-lesson')}`));
    });
  }

  render();
}
