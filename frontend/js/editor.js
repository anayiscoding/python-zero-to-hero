/**
 * Reusable Interactive Python Code Editor with syntax highlighting, line numbers,
 * Run / Clear / Reset controls, stdin input support, and Ask AI Tutor hook.
 */

import { escapeHtml } from './state.js';
import { getPyodideStatus, onPyodideStatus, runPythonCode } from './pyodide_runner.js';

const KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
  'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally',
  'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
  'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
]);

const BUILTINS = new Set([
  'print', 'input', 'len', 'range', 'int', 'float', 'str', 'bool', 'list',
  'tuple', 'set', 'dict', 'type', 'sum', 'min', 'max', 'enumerate', 'zip',
  'open', 'abs', 'round', 'sorted',
]);

export function highlightPython(code) {
  // Single-pass tokenizer avoids corrupting HTML span attributes with regex replacements
  const tokenRe = /(#[^\n]*|f?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let out = '';
  let lastIdx = 0;
  let match;

  while ((match = tokenRe.exec(code)) !== null) {
    if (match.index > lastIdx) {
      out += escapeHtml(code.slice(lastIdx, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('#')) {
      out += `<span class="tok-cmt">${escapeHtml(tok)}</span>`;
    } else if (tok.startsWith("'") || tok.startsWith('"') || tok.startsWith("f'") || tok.startsWith('f"')) {
      out += `<span class="tok-str">${escapeHtml(tok)}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="tok-num">${escapeHtml(tok)}</span>`;
    } else if (KEYWORDS.has(tok)) {
      out += `<span class="tok-kw">${escapeHtml(tok)}</span>`;
    } else if (BUILTINS.has(tok)) {
      out += `<span class="tok-bi">${escapeHtml(tok)}</span>`;
    } else {
      out += escapeHtml(tok);
    }
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < code.length) {
    out += escapeHtml(code.slice(lastIdx));
  }
  if (code.endsWith('\n')) {
    out += ' ';
  }
  return out;
}

export function mountPythonEditor(container, options = {}) {
  const {
    title = 'Interactive Python Editor',
    initialCode = "print('Hello, Python!')",
    resetCode = initialCode,
    defaultStdin = '',
    onRunResult = null,
    onAskTutor = null,
    onCodeChange = null,
  } = options;

  let currentCode = initialCode;

  container.innerHTML = `
    <div class="py-editor-box">
      <div class="py-editor-toolbar">
        <div class="py-editor-title">
          <span class="py-status-dot" data-role="dot"></span>
          <span>${escapeHtml(title)}</span>
          <span class="muted" style="font-size:0.75rem;" data-role="status-text"></span>
        </div>
        <div class="py-editor-actions">
          <button type="button" class="btn btn-success btn-sm" data-action="run">&#9654; Run Code</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="clear">Clear</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="reset">Reset</button>
          ${onAskTutor ? '<button type="button" class="btn btn-primary btn-sm" data-action="tutor">Ask AI Tutor</button>' : ''}
        </div>
      </div>

      <div class="py-code-surface">
        <div class="py-gutter" data-role="gutter">1</div>
        <div class="py-code-wrap">
          <pre class="py-highlight-layer" data-role="highlight" aria-hidden="true"></pre>
          <textarea class="py-textarea" data-role="textarea" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Python code editor"></textarea>
        </div>
      </div>

      <div class="py-stdin-bar" data-role="stdin-bar" style="display:none;">
        <span>Input values (one per line for <code>input()</code>):</span>
        <input type="text" class="py-stdin-input" data-role="stdin" placeholder="e.g. Alex" value="${escapeHtml(defaultStdin)}" />
      </div>

      <div class="py-output-box" data-role="output-wrap">
        <div class="py-output-label">Output</div>
        <div data-role="output" class="muted">Click "Run Code" to see your Python output here.</div>
        <div data-role="tip"></div>
      </div>
    </div>
  `;

  const dot = container.querySelector('[data-role="dot"]');
  const statusText = container.querySelector('[data-role="status-text"]');
  const gutter = container.querySelector('[data-role="gutter"]');
  const highlight = container.querySelector('[data-role="highlight"]');
  const textarea = container.querySelector('[data-role="textarea"]');
  const stdinBar = container.querySelector('[data-role="stdin-bar"]');
  const stdinInput = container.querySelector('[data-role="stdin"]');
  const outputEl = container.querySelector('[data-role="output"]');
  const tipEl = container.querySelector('[data-role="tip"]');
  const runBtn = container.querySelector('[data-action="run"]');

  let lastError = '';

  function syncEditor() {
    const val = textarea.value;
    currentCode = val;
    highlight.innerHTML = highlightPython(val);
    const linesCount = Math.max(1, val.split('\n').length);
    gutter.innerHTML = Array.from({ length: linesCount }, (_, i) => i + 1).join('<br>');
    textarea.style.height = `${Math.max(190, linesCount * 22 + 32)}px`;
    stdinBar.style.display = val.includes('input(') || defaultStdin ? 'flex' : 'none';
    if (onCodeChange) onCodeChange(val);
  }

  function updateStatusLabel(st) {
    if (st === 'ready') {
      dot.classList.add('ready');
      statusText.textContent = '(Python 3 Sandbox Ready)';
    } else if (st === 'loading') {
      dot.classList.remove('ready');
      statusText.textContent = '(Loading Python Sandbox...)';
    } else if (st === 'error') {
      dot.classList.remove('ready');
      statusText.textContent = '(Sandbox Offline)';
    } else {
      dot.classList.remove('ready');
      statusText.textContent = '(Sandbox Ready on Run)';
    }
  }

  updateStatusLabel(getPyodideStatus());
  const unsubStatus = onPyodideStatus(updateStatusLabel);

  textarea.value = initialCode;
  syncEditor();

  textarea.addEventListener('input', syncEditor);
  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      textarea.value = textarea.value.slice(0, start) + '    ' + textarea.value.slice(end);
      textarea.selectionStart = textarea.selectionEnd = start + 4;
      syncEditor();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      execute();
    }
  });

  async function execute() {
    runBtn.disabled = true;
    runBtn.textContent = 'Running...';
    outputEl.className = 'muted';
    outputEl.textContent = 'Running Python code in secure sandbox...';
    tipEl.innerHTML = '';
    lastError = '';

    try {
      const stdinVal = stdinInput.value ? stdinInput.value.split(',').map((s) => s.trim()) : [];
      const res = await runPythonCode(textarea.value, stdinVal);
      if (res.ok) {
        outputEl.className = '';
        outputEl.style.color = '#86efac';
        outputEl.textContent = res.stdout ? res.stdout : '(Program finished with no printed output)';
      } else {
        lastError = res.error;
        outputEl.className = '';
        outputEl.style.color = '#fca5a5';
        outputEl.textContent = (res.stdout ? res.stdout + '\n' : '') + res.error;
        if (res.friendlyTip) {
          tipEl.innerHTML = `<div class="py-friendly-error">${escapeHtml(res.friendlyTip)}</div>`;
        }
      }
      if (onRunResult) onRunResult(res, textarea.value);
    } catch (err) {
      lastError = err.message;
      outputEl.style.color = '#fca5a5';
      outputEl.textContent = err.message;
    } finally {
      runBtn.disabled = false;
      runBtn.innerHTML = '&#9654; Run Code';
    }
  }

  runBtn.addEventListener('click', execute);

  container.querySelector('[data-action="clear"]').addEventListener('click', () => {
    textarea.value = '';
    syncEditor();
    outputEl.className = 'muted';
    outputEl.style.color = '';
    outputEl.textContent = 'Editor cleared.';
    tipEl.innerHTML = '';
  });

  container.querySelector('[data-action="reset"]').addEventListener('click', () => {
    textarea.value = resetCode;
    syncEditor();
    outputEl.className = 'muted';
    outputEl.style.color = '';
    outputEl.textContent = 'Code reset to starter example.';
    tipEl.innerHTML = '';
  });

  const tutorBtn = container.querySelector('[data-action="tutor"]');
  if (tutorBtn && onAskTutor) {
    tutorBtn.addEventListener('click', () => onAskTutor(textarea.value, lastError));
  }

  return {
    getCode: () => currentCode,
    setCode: (newCode) => {
      textarea.value = newCode;
      syncEditor();
    },
    destroy: () => unsubStatus(),
  };
}
