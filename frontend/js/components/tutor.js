/**
 * AI Learning Assistant — Full page & global floating drawer.
 */

import { api } from '../api.js';
import { escapeHtml, renderRichText, showToast, state } from '../state.js';

const QUICK_PROMPTS = [
  'Explain variables with a simple analogy',
  'What is the difference between for and while loops?',
  'Explain lists vs dictionaries in plain English',
  'Give me an extra practice question',
];

export async function renderTutorPage(root) {
  let messages = [];
  if (state.user) {
    try {
      const res = await api.getTutorHistory();
      messages = res.messages || [];
    } catch {}
  }

  function render() {
    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
        <div>
          <h1 style="margin:0 0 4px;">AI Python Tutor</h1>
          <p class="muted" style="margin:0;">Your patient 24/7 personal teacher. Ask anything—even basic questions are always welcome!</p>
        </div>
        <button class="btn btn-secondary btn-sm" id="tutor-clear-btn">Clear Chat</button>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
        ${QUICK_PROMPTS.map((q) => `
          <button class="btn btn-secondary btn-sm" data-quick="${escapeHtml(q)}">${escapeHtml(q)}</button>
        `).join('')}
      </div>

      <div class="card chat-wrap" style="padding:0;">
        <div class="chat-messages" id="tutor-messages">
          ${messages.length === 0 ? `
            <div class="chat-bubble assistant">
              Hi ${escapeHtml(state.user?.name || 'there')}! I'm your personal Python tutor. Ask me to explain any concept in simple English, walk through your code line by line, give you hints without spoiling answers, or create extra practice questions!
            </div>
          ` : messages.map((m) => `
            <div class="chat-bubble ${m.role === 'user' ? 'user' : 'assistant'}">${m.role === 'user' ? escapeHtml(m.message) : renderRichText(m.message)}</div>
          `).join('')}
        </div>

        <form id="tutor-form" style="border-top:1px solid var(--border);padding:12px 14px;display:flex;flex-direction:column;gap:8px;background:var(--surface);">
          <textarea id="tutor-code-input" class="input" rows="2" placeholder="(Optional) Paste Python code here for line-by-line explanation or debugging..." style="font-family:var(--font-mono);font-size:0.84rem;"></textarea>
          <div style="display:flex;gap:8px;">
            <input id="tutor-msg-input" class="input" type="text" placeholder="Ask a Python question..." required />
            <button type="submit" class="btn btn-primary" id="tutor-send-btn">Ask Tutor</button>
          </div>
        </form>
      </div>
    `;

    const msgWrap = root.querySelector('#tutor-messages');
    msgWrap.scrollTop = msgWrap.scrollHeight;

    async function sendQuestion(text, code = '') {
      const sendBtn = root.querySelector('#tutor-send-btn');
      sendBtn.disabled = true;
      sendBtn.textContent = 'Thinking...';
      messages.push({ role: 'user', message: code ? `${text}\n\n\`\`\`python\n${code}\n\`\`\`` : text });
      render();
      try {
        const res = await api.askTutor({ message: text, code });
        messages.push({ role: 'assistant', message: res.reply });
      } catch (err) {
        messages.push({ role: 'assistant', message: `Could not reach tutor: ${err.message}` });
      }
      render();
    }

    root.querySelectorAll('[data-quick]').forEach((btn) => {
      btn.addEventListener('click', () => sendQuestion(btn.getAttribute('data-quick')));
    });

    root.querySelector('#tutor-clear-btn').addEventListener('click', async () => {
      if (state.user) {
        await api.clearTutorHistory().catch(() => {});
      }
      messages = [];
      showToast('Chat cleared.');
      render();
    });

    root.querySelector('#tutor-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const msg = root.querySelector('#tutor-msg-input').value.trim();
      const code = root.querySelector('#tutor-code-input').value.trim();
      if (!msg) return;
      sendQuestion(msg, code);
    });
  }

  render();
}

export function renderTutorDrawer(container) {
  if (!state.user) {
    container.innerHTML = '';
    return;
  }

  if (!state.drawerOpen) {
    container.innerHTML = `
      <button class="btn btn-primary ai-fab" id="open-ai-fab">AI Python Tutor</button>
    `;
    container.querySelector('#open-ai-fab').addEventListener('click', () => {
      state.drawerOpen = true;
      renderTutorDrawer(container);
    });
    return;
  }

  const ctx = state.drawerContext || {};
  container.innerHTML = `
    <div class="ai-drawer" role="dialog" aria-label="AI Python Tutor">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:var(--primary);color:#fff;">
        <div>
          <strong>AI Python Tutor</strong>
          ${ctx.lessonTitle ? `<div style="font-size:0.74rem;opacity:0.9;">Context: ${escapeHtml(ctx.lessonTitle)}</div>` : ''}
        </div>
        <button class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" id="close-ai-drawer">Close</button>
      </div>
      <div class="chat-messages" id="drawer-msgs" style="flex:1;">
        <div class="chat-bubble assistant">
          Need a hint, a line-by-line breakdown, or help fixing an error? Ask below!
        </div>
      </div>
      <form id="drawer-form" style="padding:10px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" data-dquick="Explain my code line by line">Explain code</button>
          <button type="button" class="btn btn-secondary btn-sm" data-dquick="Give me a hint to fix my code">Debug hint</button>
        </div>
        <div style="display:flex;gap:6px;">
          <input id="drawer-input" class="input" type="text" placeholder="Ask your tutor..." required />
          <button type="submit" class="btn btn-primary btn-sm">Send</button>
        </div>
      </form>
    </div>
  `;

  container.querySelector('#close-ai-drawer').addEventListener('click', () => {
    state.drawerOpen = false;
    renderTutorDrawer(container);
  });

  const msgsEl = container.querySelector('#drawer-msgs');
  async function askInDrawer(text) {
    const userDiv = document.createElement('div');
    userDiv.className = 'chat-bubble user';
    userDiv.textContent = text;
    msgsEl.appendChild(userDiv);
    msgsEl.scrollTop = msgsEl.scrollHeight;

    try {
      const res = await api.askTutor({
        message: text,
        code: ctx.code || '',
        error_text: ctx.errorText || '',
        lesson_id: ctx.lessonId || null,
        lesson_title: ctx.lessonTitle || '',
      });
      const botDiv = document.createElement('div');
      botDiv.className = 'chat-bubble assistant';
      botDiv.innerHTML = renderRichText(res.reply);
      msgsEl.appendChild(botDiv);
      msgsEl.scrollTop = msgsEl.scrollHeight;
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  container.querySelectorAll('[data-dquick]').forEach((btn) => {
    btn.addEventListener('click', () => askInDrawer(btn.getAttribute('data-dquick')));
  });

  container.querySelector('#drawer-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = container.querySelector('#drawer-input');
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';
    askInDrawer(txt);
  });
}
