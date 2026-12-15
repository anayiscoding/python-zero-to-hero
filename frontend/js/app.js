/**
 * Main SPA Router, Responsive Sidebar Shell, Topbar, and Learning Time Tracker.
 */

import { api } from './api.js';
import { renderAchievements } from './components/achievements.js';
import { renderAuthPage } from './components/auth.js';
import { renderDashboard } from './components/dashboard.js';
import { renderLanding } from './components/landing.js';
import { renderLesson } from './components/lesson.js';
import { renderPlayground } from './components/playground.js';
import { renderPracticeZone } from './components/practice.js';
import { renderProfile } from './components/profile.js';
import { renderRoadmap } from './components/roadmap.js';
import { renderTutorDrawer, renderTutorPage } from './components/tutor.js';
import { escapeHtml, initTheme, navigate, onRouteChange, setTheme, showToast, state, subscribe } from './state.js';

const PROTECTED_PREFIXES = ['/dashboard', '/lesson/', '/practice', '/tutor', '/achievements', '/profile'];

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Dashboard' },
  { path: '/roadmap', label: 'Course Roadmap' },
  { path: '/playground', label: 'Code Playground' },
  { path: '/practice', label: 'Practice Zone' },
  { path: '/tutor', label: 'AI Tutor' },
  { path: '/achievements', label: 'Achievements' },
  { path: '/profile', label: 'Profile & Settings' },
];

let cleanupActivePage = null;

function isProtected(path) {
  return PROTECTED_PREFIXES.some((p) => path.startsWith(p));
}

function renderShell(appEl, path) {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  appEl.innerHTML = `
    <div class="shell">
      <aside class="sidebar ${state.mobileMenuOpen ? 'open' : ''}" id="app-sidebar">
        <div class="brand" id="sidebar-brand">
          <div class="brand-badge">Py</div>
          <span>Python Zero to Hero</span>
        </div>

        <nav class="nav-list">
          ${NAV_ITEMS.map((item) => {
            if (!state.user && isProtected(item.path)) return '';
            const isActive = path === item.path || (item.path === '/roadmap' && path.startsWith('/lesson/'));
            return `
              <button class="nav-item ${isActive ? 'active' : ''}" data-nav="${item.path}">
                <span>${item.label}</span>
              </button>
            `;
          }).join('')}
        </nav>

        <div class="sidebar-footer">
          ${state.user ? `
            <div style="padding:4px 8px;font-size:0.84rem;">
              <div style="font-weight:700;">${escapeHtml(state.user.name)}</div>
              <div class="muted" style="font-size:0.78rem;">${escapeHtml(state.user.level?.name || 'Beginner')}</div>
            </div>
            <button class="btn btn-secondary btn-sm" id="logout-btn">Log Out</button>
          ` : `
            <button class="btn btn-primary btn-sm" data-nav="/signup">Create Free Account</button>
            <button class="btn btn-secondary btn-sm" data-nav="/login">Log In</button>
          `}
          <div class="muted" style="padding:6px 8px 0;font-size:0.75rem;">
            Made by <strong>Anay Chavan</strong>
          </div>
        </div>
      </aside>

      <div class="main-wrap">
        <header class="topbar">
          <div class="topbar-left">
            <button class="mobile-menu-btn" id="mobile-menu-toggle" aria-label="Toggle navigation">&#9776;</button>
            <span class="muted" style="font-size:0.88rem;font-weight:600;">Personal Python Learning Platform</span>
          </div>
          <div class="topbar-right">
            ${state.user ? `
              <span class="pill pill-xp">${state.user.xp} XP</span>
              <span class="pill pill-streak">${state.user.current_streak}d Streak</span>
            ` : ''}
            <button class="btn btn-ghost btn-sm" id="topbar-theme-btn">${isDark ? 'Light' : 'Dark'}</button>
          </div>
        </header>

        <main class="page-content" id="page-mount"></main>
        <footer style="padding:14px 26px 22px;text-align:center;font-size:0.82rem;" class="muted">
          Python Zero to Hero &bull; Made by <strong>Anay Chavan</strong>
        </footer>
      </div>
    </div>
    <div id="ai-drawer-mount"></div>
  `;

  appEl.querySelector('#sidebar-brand').addEventListener('click', () => navigate(state.user ? '/dashboard' : '/'));
  appEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav')));
  });

  appEl.querySelector('#mobile-menu-toggle').addEventListener('click', () => {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    appEl.querySelector('#app-sidebar').classList.toggle('open', state.mobileMenuOpen);
  });

  appEl.querySelector('#topbar-theme-btn').addEventListener('click', async () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (state.user) {
      state.user.theme = next;
      api.updateProfile({ theme: next }).catch(() => {});
    }
    renderCurrentRoute();
  });

  const logoutBtn = appEl.querySelector('#logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await api.logout().catch(() => {});
      state.user = null;
      state.drawerOpen = false;
      showToast('Logged out safely.');
      navigate('/');
    });
  }

  renderTutorDrawer(appEl.querySelector('#ai-drawer-mount'));
  return appEl.querySelector('#page-mount');
}

async function renderCurrentRoute() {
  if (cleanupActivePage) {
    cleanupActivePage();
    cleanupActivePage = null;
  }

  const appEl = document.getElementById('app');
  const path = window.location.pathname || '/';
  state.route = path;

  if (!state.user && isProtected(path)) {
    navigate('/login');
    return;
  }

  if (path === '/') {
    if (state.user) {
      navigate('/dashboard');
      return;
    }
    renderLanding(appEl);
    return;
  }

  if (path === '/login') {
    renderAuthPage(appEl, 'login');
    return;
  }
  if (path === '/signup') {
    renderAuthPage(appEl, 'signup');
    return;
  }
  if (path === '/forgot-password') {
    renderAuthPage(appEl, 'forgot');
    return;
  }

  const mount = renderShell(appEl, path);

  if (path === '/dashboard') {
    await renderDashboard(mount);
  } else if (path === '/roadmap') {
    await renderRoadmap(mount);
  } else if (path.startsWith('/lesson/')) {
    const lessonId = path.replace('/lesson/', '').trim();
    cleanupActivePage = await renderLesson(mount, lessonId);
  } else if (path === '/playground') {
    cleanupActivePage = renderPlayground(mount);
  } else if (path === '/practice') {
    cleanupActivePage = await renderPracticeZone(mount);
  } else if (path === '/tutor') {
    await renderTutorPage(mount);
  } else if (path === '/achievements') {
    await renderAchievements(mount);
  } else if (path === '/profile') {
    renderProfile(mount);
  } else {
    navigate(state.user ? '/dashboard' : '/');
  }
}

async function boot() {
  initTheme();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('/api/auth/me', { credentials: 'include', signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const me = await res.json();
      if (me.authenticated && me.user) {
        state.user = me.user;
        initTheme(me.user.theme);
      }
    }
  } catch {}

  onRouteChange(renderCurrentRoute);
  window.addEventListener('popstate', renderCurrentRoute);
  subscribe(() => {
    const drawerMount = document.getElementById('ai-drawer-mount');
    if (drawerMount) renderTutorDrawer(drawerMount);
    const xpPill = document.querySelector('.pill-xp');
    if (xpPill && state.user) xpPill.textContent = `${state.user.xp} XP`;
  });

  // Track 1 minute of active learning every 60 seconds when logged in
  setInterval(() => {
    if (state.user && document.visibilityState === 'visible') {
      api.recordTime(1).catch(() => {});
    }
  }, 60000);

  await renderCurrentRoute();
}

boot();
