/**
 * Achievements, XP, Levels, and Streak Milestones Page.
 */

import { api } from '../api.js';
import { escapeHtml } from '../state.js';

export async function renderAchievements(root) {
  root.innerHTML = `<div class="card"><p class="muted">Loading achievements...</p></div>`;

  let data;
  try {
    data = await api.getAchievements();
  } catch (err) {
    root.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    return;
  }

  root.innerHTML = `
    <div style="margin-bottom:20px;">
      <h1 style="margin:0 0 4px;">Achievements & Milestones</h1>
      <p class="muted" style="margin:0;">Earn XP, keep your daily learning streak alive, and collect every badge on your journey from Zero to Hero.</p>
    </div>

    <div class="grid grid-3" style="margin-bottom:22px;">
      <div class="card">
        <div class="muted" style="font-size:0.84rem;">Current Level & XP</div>
        <div style="font-size:1.6rem;font-weight:800;margin:6px 0;">${escapeHtml(data.level.name)} &bull; ${data.xp} XP</div>
        <div class="progress-track"><div class="progress-fill" style="width:${data.level.progress_pct}%;"></div></div>
        <div class="muted" style="font-size:0.82rem;margin-top:6px;">
          ${data.level.next_level ? `${data.level.xp_to_next} XP to ${escapeHtml(data.level.next_level)}` : 'Highest Tier Reached!'}
        </div>
      </div>

      <div class="card">
        <div class="muted" style="font-size:0.84rem;">Learning Streaks</div>
        <div style="font-size:1.6rem;font-weight:800;margin:6px 0;color:var(--warning);">${data.current_streak} Days Active</div>
        <div class="muted" style="font-size:0.82rem;">Best streak: ${data.longest_streak} days</div>
      </div>

      <div class="card">
        <div class="muted" style="font-size:0.84rem;">Badges Unlocked</div>
        <div style="font-size:1.6rem;font-weight:800;margin:6px 0;color:var(--success);">${data.earned_count} / ${data.total_badges}</div>
        <div class="muted" style="font-size:0.82rem;">${data.completed_lessons} / ${data.total_lessons} lessons completed</div>
      </div>
    </div>

    <div class="card" style="margin-bottom:22px;">
      <h3 class="card-title">Learning Levels</h3>
      <div class="grid grid-3" style="margin-top:10px;">
        ${data.tiers.map((t) => {
          const active = t.name === data.level.name;
          return `
            <div style="padding:14px;border-radius:10px;border:2px solid ${active ? 'var(--primary)' : 'var(--border)'};background:var(--bg);">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${escapeHtml(t.name)}</strong>
                ${active ? '<span class="badge badge-intermediate">Current</span>' : ''}
              </div>
              <div class="muted" style="font-size:0.82rem;margin-top:4px;">${t.min_xp}+ XP</div>
              <p class="muted" style="font-size:0.85rem;margin:6px 0 0;">${escapeHtml(t.description)}</p>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="grid grid-3">
      ${data.badges.map((b) => `
        <div class="card" style="opacity:${b.earned ? '1' : '0.62'};border-color:${b.earned ? 'var(--success)' : 'var(--border)'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="badge ${b.earned ? 'badge-done' : 'badge-intermediate'}">${b.earned ? '&#10003; Unlocked' : 'Locked'}</span>
            <span class="muted" style="font-size:0.76rem;">${b.earned_at ? b.earned_at.slice(0, 10) : ''}</span>
          </div>
          <h3 class="card-title">${escapeHtml(b.title)}</h3>
          <p class="muted" style="margin:0;font-size:0.88rem;">${escapeHtml(b.description)}</p>
        </div>
      `).join('')}
    </div>
  `;
}
