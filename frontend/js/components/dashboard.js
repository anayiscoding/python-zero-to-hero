/**
 * Personal Learning Dashboard.
 */

import { api } from '../api.js';
import { escapeHtml, navigate } from '../state.js';

export async function renderDashboard(root) {
  root.innerHTML = `<div class="card"><p class="muted">Loading your personal learning dashboard...</p></div>`;

  let data;
  try {
    data = await api.getDashboard();
  } catch (err) {
    root.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    return;
  }

  const maxWeeklyMin = Math.max(15, ...data.weekly_activity.map((d) => d.minutes));
  const cont = data.continue_lesson;

  root.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;margin-bottom:22px;">
      <div>
        <h1 style="margin:0 0 4px;font-size:1.65rem;">Welcome back, ${escapeHtml(data.welcome_name)}!</h1>
        <p class="muted" style="margin:0;">Level: <strong>${escapeHtml(data.level.name)}</strong> &bull; ${escapeHtml(data.level.description)}</p>
      </div>
      ${cont ? `
        <button class="btn btn-primary" id="dash-continue-btn">
          Continue Learning: ${escapeHtml(cont.title)} &rarr;
        </button>
      ` : ''}
    </div>

    <!-- Top KPI Cards -->
    <div class="grid grid-4" style="margin-bottom:20px;">
      <div class="card">
        <div class="muted" style="font-size:0.82rem;font-weight:600;">Course Completion</div>
        <div style="font-size:1.8rem;font-weight:800;margin:6px 0;">${data.completion_pct}%</div>
        <div class="progress-track"><div class="progress-fill" style="width:${data.completion_pct}%;"></div></div>
        <div class="muted" style="font-size:0.82rem;margin-top:6px;">${data.completed_lessons_count} of ${data.total_lessons_count} lessons</div>
      </div>

      <div class="card">
        <div class="muted" style="font-size:0.82rem;font-weight:600;">Current Streak</div>
        <div style="font-size:1.8rem;font-weight:800;margin:6px 0;color:var(--warning);">${data.current_streak} day${data.current_streak === 1 ? '' : 's'}</div>
        <div class="muted" style="font-size:0.82rem;">Longest streak: ${data.longest_streak} days</div>
        <div class="muted" style="font-size:0.82rem;">Total XP: <strong>${data.xp} XP</strong></div>
      </div>

      <div class="card">
        <div class="muted" style="font-size:0.82rem;font-weight:600;">Quiz Performance</div>
        <div style="font-size:1.8rem;font-weight:800;margin:6px 0;color:var(--success);">${data.quiz_performance.avg_score}%</div>
        <div class="muted" style="font-size:0.82rem;">${data.quiz_performance.passed_count} passed out of ${data.quiz_performance.attempts} attempts</div>
      </div>

      <div class="card">
        <div class="muted" style="font-size:0.82rem;font-weight:600;">Total Learning Time</div>
        <div style="font-size:1.8rem;font-weight:800;margin:6px 0;">${data.total_learning_minutes} min</div>
        <div class="muted" style="font-size:0.82rem;">Daily goal: ${data.daily_goal.completed_minutes} / ${data.daily_goal.target_minutes} min today</div>
        <div class="progress-track" style="margin-top:6px;"><div class="progress-fill success" style="width:${data.daily_goal.pct}%;"></div></div>
      </div>
    </div>

    <!-- Goals & Weekly Chart -->
    <div class="grid grid-2" style="margin-bottom:20px;">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 class="card-title" style="margin:0;">Weekly Learning Activity</h3>
          <span class="badge badge-intermediate">Weekly goal: ${data.weekly_goal.completed_lessons}/${data.weekly_goal.target_lessons} lessons</span>
        </div>
        <div class="bar-chart">
          ${data.weekly_activity.map((d) => {
            const hPct = Math.max(6, Math.round((d.minutes / maxWeeklyMin) * 100));
            return `
              <div class="bar-col" title="${d.date}: ${d.minutes} min, ${d.xp} XP">
                <span style="font-size:0.72rem;color:var(--text-muted);">${d.minutes}m</span>
                <div class="bar-fill" style="height:${hPct}%;"></div>
                <span style="font-size:0.76rem;font-weight:600;">${escapeHtml(d.label)}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 class="card-title" style="margin:0;">Level Progress</h3>
          <span class="badge badge-beginner">${escapeHtml(data.level.name)}</span>
        </div>
        <p class="muted" style="font-size:0.9rem;margin-top:0;">
          ${data.level.next_level
            ? `Earn <strong>${data.level.xp_to_next} more XP</strong> to reach <strong>${escapeHtml(data.level.next_level)}</strong>!`
            : 'You have reached the top Advanced tier!'}
        </p>
        <div class="progress-track" style="height:12px;margin-bottom:16px;">
          <div class="progress-fill" style="width:${data.level.progress_pct}%;"></div>
        </div>

        <h4 style="margin:12px 0 8px;font-size:0.92rem;">Recent Quiz Scores</h4>
        ${data.quiz_performance.recent.length ? `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${data.quiz_performance.recent.slice(-4).map((q) => `
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.86rem;">
                <span>${escapeHtml(q.lesson_title)}</span>
                <span class="badge ${q.passed ? 'badge-done' : 'badge-advanced'}">${q.percentage}% (${q.score}/${q.total_questions})</span>
              </div>
            `).join('')}
          </div>
        ` : '<p class="muted" style="font-size:0.86rem;">Complete a lesson quiz to see your scores here!</p>'}
      </div>
    </div>

    <!-- Recently Completed & Upcoming Topics -->
    <div class="grid grid-2" style="margin-bottom:20px;">
      <div class="card">
        <h3 class="card-title">Recently Completed Lessons</h3>
        ${data.recently_completed.length ? `
          <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px;">
            ${data.recently_completed.map((item) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:var(--surface-alt);border-radius:10px;">
                <div>
                  <div style="font-weight:600;font-size:0.92rem;">&#10003; ${escapeHtml(item.title)}</div>
                  <div class="muted" style="font-size:0.78rem;">${escapeHtml(item.module_title)}</div>
                </div>
                <button class="btn btn-secondary btn-sm" data-open-lesson="${escapeHtml(item.lesson_id)}">Review</button>
              </div>
            `).join('')}
          </div>
        ` : '<p class="muted" style="font-size:0.9rem;">No completed lessons yet—start Module 1 to earn your first badge!</p>'}
      </div>

      <div class="card">
        <h3 class="card-title">Upcoming Topics</h3>
        <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px;">
          ${data.upcoming_topics.map((item) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:var(--surface-alt);border-radius:10px;">
              <div>
                <div style="font-weight:600;font-size:0.92rem;">${escapeHtml(item.title)}</div>
                <div class="muted" style="font-size:0.78rem;">Module ${item.module_order}: ${escapeHtml(item.module_title)} &bull; ~${item.estimated_minutes} min &bull; +${item.xp_reward} XP</div>
              </div>
              <button class="btn btn-primary btn-sm" data-open-lesson="${escapeHtml(item.id)}">Start</button>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <!-- Module Progress Overview -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <h3 class="card-title" style="margin:0;">All 10 Modules Progress</h3>
        <button class="btn btn-secondary btn-sm" id="dash-roadmap-btn">View Full Roadmap</button>
      </div>
      <div class="grid grid-2">
        ${data.module_progress.map((m) => `
          <div style="padding:10px 12px;border:1px solid var(--border);border-radius:10px;">
            <div style="display:flex;justify-content:space-between;font-size:0.88rem;font-weight:600;margin-bottom:6px;">
              <span>Module ${m.order_index}: ${escapeHtml(m.title)}</span>
              <span>${m.completed_lessons}/${m.total_lessons}</span>
            </div>
            <div class="progress-track"><div class="progress-fill ${m.pct === 100 ? 'success' : ''}" style="width:${m.pct}%;"></div></div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  const contBtn = root.querySelector('#dash-continue-btn');
  if (contBtn && cont) {
    contBtn.addEventListener('click', () => navigate(`/lesson/${cont.id}`));
  }
  root.querySelector('#dash-roadmap-btn').addEventListener('click', () => navigate('/roadmap'));
  root.querySelectorAll('[data-open-lesson]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(`/lesson/${btn.getAttribute('data-open-lesson')}`));
  });
}
