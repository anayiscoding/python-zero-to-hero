/**
 * Authentication Pages: Sign Up, Login, and Forgot / Reset Password.
 */

import { api } from '../api.js';
import { escapeHtml, initTheme, navigate, notify, showToast, state } from '../state.js';

export function renderAuthPage(root, mode = 'login') {
  let activeMode = mode; // 'login' | 'signup' | 'forgot'
  let resetTokenPreview = '';

  function render() {
    root.innerHTML = `
      <div class="auth-page">
        <div class="auth-card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
            <div class="brand" style="padding:0;" id="auth-home-brand">
              <div class="brand-badge">Py</div>
              <span>Python Zero to Hero</span>
            </div>
            <button class="btn btn-ghost btn-sm" id="auth-back-home">Home</button>
          </div>

          <div id="auth-alert"></div>

          ${activeMode === 'signup' ? `
            <h2 style="margin:0 0 6px;">Create your free account</h2>
            <p class="muted" style="margin:0 0 20px;font-size:0.92rem;">Save your lessons, quiz scores, XP, and streaks across devices.</p>
            <form id="signup-form">
              <div class="form-group">
                <label for="signup-name">Your Name</label>
                <input id="signup-name" class="input" type="text" placeholder="e.g. Alex" required />
              </div>
              <div class="form-group">
                <label for="signup-email">Email Address</label>
                <input id="signup-email" class="input" type="email" placeholder="you@example.com" required />
              </div>
              <div class="form-group">
                <label for="signup-password">Password (at least 6 characters)</label>
                <input id="signup-password" class="input" type="password" minlength="6" placeholder="Create a password" required />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%;">Create Account & Start Learning</button>
            </form>
            <p class="muted" style="text-align:center;margin-top:16px;font-size:0.9rem;">
              Already have an account? <a href="/login" id="switch-to-login">Log in</a>
            </p>
          ` : ''}

          ${activeMode === 'login' ? `
            <h2 style="margin:0 0 6px;">Welcome back!</h2>
            <p class="muted" style="margin:0 0 20px;font-size:0.92rem;">Log in to pick up right where you stopped.</p>
            <form id="login-form">
              <div class="form-group">
                <label for="login-email">Email Address</label>
                <input id="login-email" class="input" type="email" placeholder="you@example.com" required />
              </div>
              <div class="form-group">
                <label for="login-password">Password</label>
                <input id="login-password" class="input" type="password" placeholder="Your password" required />
              </div>
              <div style="display:flex;justify-content:flex-end;margin-bottom:16px;">
                <a href="/forgot-password" id="switch-to-forgot" style="font-size:0.86rem;">Forgot password?</a>
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%;">Log In</button>
            </form>
            <p class="muted" style="text-align:center;margin-top:16px;font-size:0.9rem;">
              New to coding? <a href="/signup" id="switch-to-signup">Create a free account</a>
            </p>
          ` : ''}

          ${activeMode === 'forgot' ? `
            <h2 style="margin:0 0 6px;">Reset your password</h2>
            <p class="muted" style="margin:0 0 18px;font-size:0.92rem;">Step 1: Request a reset code. Step 2: Enter the code and a new password.</p>
            <form id="forgot-form">
              <div class="form-group">
                <label for="forgot-email">Account Email</label>
                <input id="forgot-email" class="input" type="email" placeholder="you@example.com" required />
              </div>
              <button type="submit" class="btn btn-secondary" style="width:100%;margin-bottom:18px;">Send Reset Code</button>
            </form>

            ${resetTokenPreview ? `
              <div class="alert alert-success">
                <strong>Reset Code Generated:</strong><br/>
                <code style="word-break:break-all;font-family:var(--font-mono);">${escapeHtml(resetTokenPreview)}</code>
              </div>
            ` : ''}

            <form id="reset-form">
              <div class="form-group">
                <label for="reset-token">Reset Code</label>
                <input id="reset-token" class="input" type="text" value="${escapeHtml(resetTokenPreview)}" placeholder="Paste reset code" required />
              </div>
              <div class="form-group">
                <label for="reset-new-pw">New Password</label>
                <input id="reset-new-pw" class="input" type="password" minlength="6" placeholder="At least 6 characters" required />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%;">Update Password</button>
            </form>
            <p class="muted" style="text-align:center;margin-top:16px;font-size:0.9rem;">
              Remembered it? <a href="/login" id="switch-back-login">Back to Log In</a>
            </p>
          ` : ''}

          <div style="border-top:1px solid var(--border);margin-top:20px;padding-top:12px;text-align:center;font-size:0.8rem;" class="muted">
            Made by <strong>Anay Chavan</strong>
          </div>
        </div>
      </div>
    `;

    const alertBox = root.querySelector('#auth-alert');
    const showAlert = (msg, ok = false) => {
      alertBox.innerHTML = `<div class="alert ${ok ? 'alert-success' : 'alert-error'}">${escapeHtml(msg)}</div>`;
    };

    root.querySelector('#auth-home-brand').addEventListener('click', () => navigate('/'));
    root.querySelector('#auth-back-home').addEventListener('click', () => navigate('/'));

    const switchLogin = root.querySelector('#switch-to-login');
    if (switchLogin) switchLogin.addEventListener('click', (e) => { e.preventDefault(); navigate('/login'); });

    const switchSignup = root.querySelector('#switch-to-signup');
    if (switchSignup) switchSignup.addEventListener('click', (e) => { e.preventDefault(); navigate('/signup'); });

    const switchForgot = root.querySelector('#switch-to-forgot');
    if (switchForgot) switchForgot.addEventListener('click', (e) => { e.preventDefault(); activeMode = 'forgot'; render(); });

    const switchBackLogin = root.querySelector('#switch-back-login');
    if (switchBackLogin) switchBackLogin.addEventListener('click', (e) => { e.preventDefault(); navigate('/login'); });

    const signupForm = root.querySelector('#signup-form');
    if (signupForm) {
      signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const name = root.querySelector('#signup-name').value.trim();
          const email = root.querySelector('#signup-email').value.trim();
          const password = root.querySelector('#signup-password').value;
          const res = await api.signup({ name, email, password });
          state.user = res.user;
          initTheme(res.user.theme);
          showToast(`Welcome, ${res.user.name}! Your Python journey begins.`, 'success');
          navigate('/dashboard');
        } catch (err) {
          showAlert(err.message);
        }
      });
    }

    const loginForm = root.querySelector('#login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const email = root.querySelector('#login-email').value.trim();
          const password = root.querySelector('#login-password').value;
          const res = await api.login({ email, password });
          state.user = res.user;
          initTheme(res.user.theme);
          showToast(`Welcome back, ${res.user.name}!`, 'success');
          navigate('/dashboard');
        } catch (err) {
          showAlert(err.message);
        }
      });
    }

    const forgotForm = root.querySelector('#forgot-form');
    if (forgotForm) {
      forgotForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const email = root.querySelector('#forgot-email').value.trim();
          const res = await api.forgotPassword(email);
          if (res.reset_token) {
            resetTokenPreview = res.reset_token;
          }
          render();
          root.querySelector('#auth-alert').innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
        } catch (err) {
          showAlert(err.message);
        }
      });
    }

    const resetForm = root.querySelector('#reset-form');
    if (resetForm) {
      resetForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const token = root.querySelector('#reset-token').value.trim();
          const newPw = root.querySelector('#reset-new-pw').value;
          const res = await api.resetPassword(token, newPw);
          showToast(res.message, 'success');
          navigate('/login');
        } catch (err) {
          showAlert(err.message);
        }
      });
    }
  }

  render();
}
