/**
 * Shared reactive state, navigation, theme, toast notifications, and formatting helpers.
 */

export const state = {
  user: null,
  route: '/',
  curriculum: null,
  drawerOpen: false,
  drawerContext: { lessonId: null, lessonTitle: '', code: '', errorText: '' },
  mobileMenuOpen: false,
};

const listeners = new Set();
let routeListener = null;

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function onRouteChange(fn) {
  routeListener = fn;
}

export function notify() {
  listeners.forEach((fn) => fn(state));
}

export function setTheme(theme) {
  const mode = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', mode);
  localStorage.setItem('pyhero_theme', mode);
}

export function initTheme(userTheme) {
  const stored = userTheme || localStorage.getItem('pyhero_theme') || 'light';
  setTheme(stored);
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderRichText(text) {
  // Lightweight safe formatter for **bold**, `code`, and ```python blocks
  let html = escapeHtml(text || '');
  html = html.replace(/```python\n([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
  html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
  html = html.replace(/`([^`\n]+)`/g, '<code style="background:var(--surface-alt);padding:2px 6px;border-radius:5px;font-family:var(--font-mono);font-size:0.86em;">$1</code>');
  html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  return html;
}

export function navigate(path) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path);
  }
  state.route = path;
  state.mobileMenuOpen = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (routeListener) {
    routeListener();
  } else {
    notify();
  }
}
