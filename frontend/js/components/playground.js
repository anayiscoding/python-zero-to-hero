/**
 * Code Playground — standalone sandboxed Python editor with starter templates.
 */

import { mountPythonEditor } from '../editor.js';
import { escapeHtml, notify, state } from '../state.js';

const TEMPLATES = [
  {
    id: 'hello',
    name: 'Hello & Variables',
    code: "name = 'Python Explorer'\nlevel = 1\nprint(f'Welcome, {name}! Starting at Level {level}.')\nprint('5 + 7 =', 5 + 7)",
  },
  {
    id: 'loop',
    name: 'Multiplication Table',
    code: "number = 7\nfor i in range(1, 11):\n    print(f'{number} x {i} = {number * i}')",
  },
  {
    id: 'dict',
    name: 'Expense Summary',
    code: "expenses = {'Coffee': 4.5, 'Lunch': 12.0, 'Book': 18.5}\ntotal = sum(expenses.values())\nfor item, cost in expenses.items():\n    print(f'{item}: ${cost:.2f}')\nprint(f'Total spent: ${total:.2f}')",
  },
  {
    id: 'oop',
    name: 'Mini Game Hero (OOP)',
    code: "class Hero:\n    def __init__(self, name, hp=100):\n        self.name = name\n        self.hp = hp\n    def heal(self, amount):\n        self.hp += amount\n        print(f'{self.name} healed! HP is now {self.hp}')\n\nhero = Hero('Nova', 80)\nhero.heal(25)",
  },
  {
    id: 'input',
    name: 'Interactive Greeting (input)',
    code: "name = input('What is your name? ')\nage = int(input('How old are you? '))\nprint(f'Hi {name}! In 5 years you will be {age + 5}.')",
    stdin: 'Sam, 20',
  },
];

export function renderPlayground(root) {
  let activeTpl = TEMPLATES[0];
  let editorCtrl = null;

  root.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;margin-bottom:18px;">
      <div>
        <h1 style="margin:0 0 4px;">Python Code Playground</h1>
        <p class="muted" style="margin:0;">Experiment freely in a safe WebAssembly Python 3 sandbox. Press <strong>Ctrl+Enter</strong> or click <strong>Run Code</strong>.</p>
      </div>
    </div>

    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;">
      <span class="muted" style="align-self:center;font-size:0.86rem;font-weight:600;">Starter Templates:</span>
      ${TEMPLATES.map((t) => `
        <button class="btn btn-sm ${t.id === activeTpl.id ? 'btn-primary' : 'btn-secondary'}" data-tpl="${escapeHtml(t.id)}">${escapeHtml(t.name)}</button>
      `).join('')}
    </div>

    <div id="playground-editor-mount"></div>
  `;

  function mountEditorFor(tpl) {
    if (editorCtrl) editorCtrl.destroy();
    editorCtrl = mountPythonEditor(root.querySelector('#playground-editor-mount'), {
      title: `Playground — ${tpl.name}`,
      initialCode: tpl.code,
      resetCode: tpl.code,
      defaultStdin: tpl.stdin || '',
      onAskTutor: (code, err) => {
        state.drawerContext = {
          lessonId: null,
          lessonTitle: 'Code Playground',
          code,
          errorText: err,
        };
        state.drawerOpen = true;
        notify();
      },
    });
  }

  mountEditorFor(activeTpl);

  root.querySelectorAll('[data-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-tpl');
      activeTpl = TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
      root.querySelectorAll('[data-tpl]').forEach((b) => {
        b.className = `btn btn-sm ${b.getAttribute('data-tpl') === activeTpl.id ? 'btn-primary' : 'btn-secondary'}`;
      });
      mountEditorFor(activeTpl);
    });
  });

  return () => {
    if (editorCtrl) editorCtrl.destroy();
  };
}
