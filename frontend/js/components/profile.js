/**
 * Profile & Settings Page.
 */

import { api } from '../api.js';
import { escapeHtml, notify, setTheme, showToast, state } from '../state.js';

export function renderProfile(root) {
  const u = state.user;

  root.innerHTML = `
    <div style="margin-bottom:20px;">
      <h1 style="margin:0 0 4px;">Profile & Settings</h1>
      <p class="muted" style="margin:0;">Personalize your learning goals, theme, AI tutor style, and account security.</p>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <h3 class="card-title">Learning Preferences</h3>
        <form id="profile-form" style="margin-top:12px;">
          <div class="form-group">
            <label for="prof-name">Display Name</label>
            <input id="prof-name" class="input" type="text" value="${escapeHtml(u.name)}" required />
          </div>
          <div class="form-group">
            <label for="prof-email">Email</label>
            <input id="prof-email" class="input" type="email" value="${escapeHtml(u.email)}" disabled />
          </div>
          <div class="form-group">
            <label for="prof-theme">Appearance Theme</label>
            <select id="prof-theme" class="input">
              <option value="light" ${u.theme === 'light' ? 'selected' : ''}>Light Mode</option>
              <option value="dark" ${u.theme === 'dark' ? 'selected' : ''}>Dark Mode</option>
            </select>
          </div>
          <div class="form-group">
            <label for="prof-daily">Daily Learning Goal (minutes)</label>
            <input id="prof-daily" class="input" type="number" min="5" max="180" value="${u.daily_goal_minutes}" required />
          </div>
          <div class="form-group">
            <label for="prof-weekly">Weekly Lesson Goal (lessons)</label>
            <input id="prof-weekly" class="input" type="number" min="1" max="50" value="${u.weekly_goal_lessons}" required />
          </div>
          <div class="form-group">
            <label for="prof-ai">AI Tutor Explanation Style</label>
            <select id="prof-ai" class="input">
              <option value="absolute_beginner" ${u.ai_level === 'absolute_beginner' ? 'selected' : ''}>Absolute Beginner (Super simple English + analogies)</option>
              <option value="curious_learner" ${u.ai_level === 'curious_learner' ? 'selected' : ''}>Curious Learner (Clear examples + gentle nudges)</option>
              <option value="intermediate" ${u.ai_level === 'intermediate' ? 'selected' : ''}>Intermediate (Concise + best practices)</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary">Save Settings</button>
        </form>
      </div>

      <div class="card">
        <h3 class="card-title">Change Password</h3>
        <form id="pw-form" style="margin-top:12px;">
          <div class="form-group">
            <label for="cur-pw">Current Password</label>
            <input id="cur-pw" class="input" type="password" required />
          </div>
          <div class="form-group">
            <label for="new-pw">New Password (6+ characters)</label>
            <input id="new-pw" class="input" type="password" minlength="6" required />
          </div>
          <button type="submit" class="btn btn-secondary">Update Password</button>
        </form>
      </div>
    </div>
  `;

  root.querySelector('#profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: root.querySelector('#prof-name').value.trim(),
        theme: root.querySelector('#prof-theme').value,
        daily_goal_minutes: Number(root.querySelector('#prof-daily').value),
        weekly_goal_lessons: Number(root.querySelector('#prof-weekly').value),
        ai_level: root.querySelector('#prof-ai').value,
      };
      const res = await api.updateProfile(payload);
      state.user = res.user;
      setTheme(res.user.theme);
      showToast('Profile settings saved!', 'success');
      notify();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  root.querySelector('#pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const current_password = root.querySelector('#cur-pw').value;
      const new_password = root.querySelector('#new-pw').value;
      await api.changePassword({ current_password, new_password });
      root.querySelector('#pw-form').reset();
      showToast('Password updated successfully!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}
