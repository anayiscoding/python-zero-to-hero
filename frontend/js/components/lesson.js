/**
 * Lesson Page — enforces the full 10-part beginner-friendly teaching structure:
 * Glossary, 1. Concept, 2. Real-life Analogy, 3. Syntax, 4. Code Example,
 * 5. Line-by-line Explanation, 6. Expected Output, 7. Common Mistakes,
 * 8. Interactive Practice, 9. Quiz (3-5 questions), 10. Completion.
 */

import { api } from '../api.js';
import { mountPythonEditor } from '../editor.js';
import { escapeHtml, navigate, notify, showToast, state } from '../state.js';

export async function renderLesson(root, lessonId) {
  root.innerHTML = `<div class="card"><p class="muted">Loading lesson...</p></div>`;

  let payload;
  try {
    payload = await api.getLesson(lessonId);
  } catch (err) {
    root.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    return;
  }

  const { lesson, progress, prev_lesson, next_lesson } = payload;
  const c = lesson.content;
  let practiceDone = progress.practice_completed;
  let quizPassed = progress.quiz_passed;
  let lessonDone = progress.status === 'completed';
  let quizResult = null;
  let editorCtrl = null;

  const starterCode = progress.saved_code || c.practice.starter_code || c.code_example;
  const testInputs = (c.practice.test_inputs || []).join(', ');

  root.innerHTML = `
    <div class="lesson-header">
      <div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
          <button class="btn btn-ghost btn-sm" id="lesson-back-roadmap">&larr; Roadmap</button>
          <span class="badge badge-intermediate">Module ${lesson.module_order}: ${escapeHtml(lesson.module_title)}</span>
          <span class="badge ${lessonDone ? 'badge-done' : 'badge-beginner'}" id="lesson-status-badge">
            ${lessonDone ? '&#10003; Completed' : `Lesson ${lesson.module_order}.${lesson.order_index}`}
          </span>
        </div>
        <h1 style="margin:0;font-size:1.75rem;">${escapeHtml(lesson.title)}</h1>
        <p class="muted" style="margin:4px 0 0;font-size:0.9rem;">Estimated time: ~${lesson.estimated_minutes} min &bull; Reward: +${lesson.xp_reward} XP</p>
      </div>
      <div style="display:flex;gap:8px;">
        ${prev_lesson ? `<button class="btn btn-secondary btn-sm" id="prev-lesson-btn">&larr; Previous</button>` : ''}
        ${next_lesson ? `<button class="btn btn-secondary btn-sm" id="next-lesson-top-btn">Next &rarr;</button>` : ''}
      </div>
    </div>

    ${c.glossary && c.glossary.length ? `
      <div class="lesson-section" style="background:var(--surface-alt);">
        <div class="step-chip">Before We Start &bull; New Words Explained</div>
        <div style="display:grid;gap:8px;">
          ${c.glossary.map((g) => `
            <div><strong>${escapeHtml(g.term)}:</strong> <span class="muted">${escapeHtml(g.meaning)}</span></div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    <!-- 1. Concept -->
    <div class="lesson-section">
      <div class="step-chip">1. Concept</div>
      <p style="font-size:1.03rem;margin:0;">${escapeHtml(c.concept)}</p>
    </div>

    <!-- 2. Real-life Analogy -->
    <div class="lesson-section">
      <div class="step-chip">2. Real-Life Analogy</div>
      <div class="analogy-box">${escapeHtml(c.analogy)}</div>
    </div>

    <!-- 3. Syntax -->
    <div class="lesson-section">
      <div class="step-chip">3. Syntax</div>
      <div class="code-block">${escapeHtml(c.syntax)}</div>
    </div>

    <!-- 4. Code Example & 5. Line-by-Line & 6. Expected Output -->
    <div class="lesson-section">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div class="step-chip" style="margin-bottom:0;">4. Working Code Example</div>
        <button class="btn btn-secondary btn-sm" id="load-example-btn">Load Example into Practice Editor</button>
      </div>
      <div class="code-block">${escapeHtml(c.code_example)}</div>

      <div class="step-chip" style="margin-top:16px;">5. Line-by-Line Explanation</div>
      <div style="border:1px solid var(--border);border-radius:10px;overflow:hidden;margin-bottom:16px;">
        ${c.line_by_line.map((row) => `
          <div class="line-explain-item">
            <div class="line-explain-code">${escapeHtml(row.line)}</div>
            <div style="font-size:0.92rem;">${escapeHtml(row.explanation)}</div>
          </div>
        `).join('')}
      </div>

      <div class="step-chip">6. Expected Output</div>
      <div class="code-block" style="color:#86efac;">${escapeHtml(c.expected_output)}</div>
    </div>

    <!-- 7. Common Mistakes -->
    <div class="lesson-section">
      <div class="step-chip">7. Common Beginner Mistakes</div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${c.common_mistakes.map((m) => `
          <div style="padding:12px 14px;border-radius:10px;background:var(--danger-soft);border-left:4px solid var(--danger);">
            <div><strong>Watch out:</strong> ${escapeHtml(m.mistake)}</div>
            <div style="margin-top:4px;"><strong>Easy fix:</strong> ${escapeHtml(m.fix)}</div>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- 8. Interactive Practice -->
    <div class="lesson-section" id="practice-section">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
        <div class="step-chip" style="margin-bottom:0;">8. Interactive Practice</div>
        <span class="badge ${practiceDone ? 'badge-done' : 'badge-advanced'}" id="practice-badge">
          ${practiceDone ? '&#10003; Practice Passed (+20 XP)' : 'Run code to verify'}
        </span>
      </div>
      <p style="font-size:0.98rem;margin:0 0 12px;"><strong>Your Task:</strong> ${escapeHtml(c.practice.prompt)}</p>
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" id="toggle-hint-btn">Show Hint</button>
        <button class="btn btn-ghost btn-sm" id="show-solution-btn">Show Solution</button>
      </div>
      <div id="practice-hint-box" class="alert alert-success" style="display:none;"></div>
      <div id="lesson-editor-mount"></div>
      <div id="practice-feedback" style="margin-top:10px;"></div>
    </div>

    <!-- 9. Lesson Quiz -->
    <div class="lesson-section" id="quiz-section">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <div class="step-chip" style="margin-bottom:0;">9. Knowledge Check Quiz (${lesson.quiz.length} Questions)</div>
        <span class="badge ${quizPassed ? 'badge-done' : 'badge-intermediate'}" id="quiz-badge">
          ${quizPassed ? `&#10003; Passed (Best: ${progress.best_quiz_score}%)` : 'Pass with 60%+'}
        </span>
      </div>

      <form id="lesson-quiz-form">
        ${lesson.quiz.map((q, idx) => `
          <div class="quiz-question" data-qid="${escapeHtml(q.id)}">
            <div style="font-weight:700;">Q${idx + 1}. ${escapeHtml(q.question)}</div>
            ${q.code ? `<div class="code-block">${escapeHtml(q.code)}</div>` : ''}
            ${q.type === 'fill_blank' ? `
              <input type="text" class="input" style="margin-top:10px;" name="q_${escapeHtml(q.id)}" placeholder="Type your answer..." />
            ` : `
              <div class="quiz-options">
                ${(q.options || []).map((opt, optIdx) => `
                  <label class="quiz-option">
                    <input type="radio" name="q_${escapeHtml(q.id)}" value="${optIdx}" />
                    <span>${escapeHtml(opt)}</span>
                  </label>
                `).join('')}
              </div>
            `}
            <div class="quiz-q-feedback" data-feedback-for="${escapeHtml(q.id)}"></div>
          </div>
        `).join('')}
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <button type="submit" class="btn btn-primary" id="submit-quiz-btn">Check Answers</button>
          <button type="button" class="btn btn-secondary" id="retry-quiz-btn" style="display:none;">Retry Quiz</button>
          <span id="quiz-score-summary" style="font-weight:700;"></span>
        </div>
      </form>
    </div>

    <!-- 10. Lesson Completion -->
    <div class="lesson-section" style="border-color:var(--primary);">
      <div class="step-chip">10. Lesson Completion</div>
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
        <div>
          <h3 style="margin:0 0 4px;">Ready to wrap up this lesson?</h3>
          <p class="muted" style="margin:0;font-size:0.9rem;">
            Complete either the Interactive Practice or the Lesson Quiz above to unlock completion and claim +${lesson.xp_reward} XP.
          </p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn ${lessonDone ? 'btn-success' : 'btn-primary'}" id="complete-lesson-btn">
            ${lessonDone ? '&#10003; Lesson Completed' : `Mark Lesson Complete (+${lesson.xp_reward} XP)`}
          </button>
          ${next_lesson ? `<button class="btn btn-secondary" id="next-lesson-btn">Next: ${escapeHtml(next_lesson.title)} &rarr;</button>` : ''}
        </div>
      </div>
    </div>
  `;

  // Wire navigation
  root.querySelector('#lesson-back-roadmap').addEventListener('click', () => navigate('/roadmap'));
  const prevBtn = root.querySelector('#prev-lesson-btn');
  if (prevBtn) prevBtn.addEventListener('click', () => navigate(`/lesson/${prev_lesson.id}`));
  const nextTopBtn = root.querySelector('#next-lesson-top-btn');
  if (nextTopBtn) nextTopBtn.addEventListener('click', () => navigate(`/lesson/${next_lesson.id}`));
  const nextBtn = root.querySelector('#next-lesson-btn');
  if (nextBtn) nextBtn.addEventListener('click', () => navigate(`/lesson/${next_lesson.id}`));

  // Hint & Solution toggles
  const hintBox = root.querySelector('#practice-hint-box');
  root.querySelector('#toggle-hint-btn').addEventListener('click', () => {
    const visible = hintBox.style.display === 'block';
    hintBox.style.display = visible ? 'none' : 'block';
    hintBox.textContent = `Hint: ${c.practice.hint}`;
  });
  root.querySelector('#show-solution-btn').addEventListener('click', () => {
    if (editorCtrl && c.practice.solution_code) {
      editorCtrl.setCode(c.practice.solution_code);
      showToast('Solution loaded into editor—click Run Code to test it!');
    }
  });

  // Mount interactive Python editor
  const practiceFeedback = root.querySelector('#practice-feedback');
  editorCtrl = mountPythonEditor(root.querySelector('#lesson-editor-mount'), {
    title: `Practice Sandbox — ${lesson.title}`,
    initialCode: starterCode,
    resetCode: c.practice.starter_code || c.code_example,
    defaultStdin: testInputs,
    onAskTutor: (currentCode, errText) => {
      state.drawerContext = {
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        code: currentCode,
        errorText: errText,
      };
      state.drawerOpen = true;
      notify();
    },
    onRunResult: async (res, code) => {
      if (state.user) {
        api.saveCode(lesson.id, code).catch(() => {});
      }
      if (!res.ok) {
        practiceFeedback.innerHTML = `<div class="alert alert-error">Fix the error shown above and click Run Code again!</div>`;
        return;
      }
      const expectedList = c.practice.expected_stdout_contains || [];
      const allMatched = expectedList.every((needle) => res.stdout.includes(needle));
      if (allMatched) {
        practiceFeedback.innerHTML = `<div class="alert alert-success">&#10003; Awesome! Your code produced the expected output!</div>`;
        if (state.user && !practiceDone) {
          try {
            const pRes = await api.completePractice(lesson.id, code);
            practiceDone = true;
            const pBadge = root.querySelector('#practice-badge');
            pBadge.className = 'badge badge-done';
            pBadge.innerHTML = '&#10003; Practice Passed (+20 XP)';
            if (pRes.xp_awarded > 0) {
              state.user.xp += pRes.xp_awarded;
              showToast(`+${pRes.xp_awarded} XP earned for completing practice!`, 'success');
              notify();
            }
            (pRes.new_badges || []).forEach((b) => showToast(`Badge Unlocked: ${b.title}!`, 'success'));
          } catch {}
        }
      } else {
        practiceFeedback.innerHTML = `<div class="alert alert-error">Your code ran, but the output didn't match the task yet. Expected output to contain: <code>${escapeHtml(expectedList.join(', '))}</code></div>`;
      }
    },
  });

  root.querySelector('#load-example-btn').addEventListener('click', () => {
    editorCtrl.setCode(c.code_example);
    root.querySelector('#practice-section').scrollIntoView({ behavior: 'smooth' });
  });

  // Quiz submission
  const quizForm = root.querySelector('#lesson-quiz-form');
  const retryBtn = root.querySelector('#retry-quiz-btn');
  const scoreSummary = root.querySelector('#quiz-score-summary');

  quizForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user) {
      showToast('Please log in to save quiz scores!', 'error');
      navigate('/login');
      return;
    }

    const answers = {};
    for (const q of lesson.quiz) {
      if (q.type === 'fill_blank') {
        const inp = quizForm.querySelector(`[name="q_${q.id}"]`);
        answers[q.id] = inp ? inp.value : '';
      } else {
        const checked = quizForm.querySelector(`[name="q_${q.id}"]:checked`);
        answers[q.id] = checked ? Number(checked.value) : null;
      }
    }

    try {
      quizResult = await api.submitQuiz(lesson.id, answers);
      for (const r of quizResult.results) {
        const fbEl = quizForm.querySelector(`[data-feedback-for="${r.id}"]`);
        if (fbEl) {
          fbEl.innerHTML = `
            <div class="quiz-feedback ${r.correct ? 'ok' : 'bad'}">
              <strong>${r.correct ? '&#10003; Correct!' : '&#10007; Incorrect.'}</strong>
              ${!r.correct ? ` Correct answer: <strong>${escapeHtml(r.correct_answer)}</strong>.` : ''}
              <div style="margin-top:4px;">${escapeHtml(r.explanation)}</div>
            </div>
          `;
        }
      }
      scoreSummary.textContent = `Score: ${quizResult.score}/${quizResult.total} (${quizResult.percentage}%) — ${quizResult.passed ? 'Passed!' : 'Try again for 60%+'}`;
      scoreSummary.style.color = quizResult.passed ? 'var(--success)' : 'var(--danger)';
      retryBtn.style.display = 'inline-flex';

      if (quizResult.passed) {
        quizPassed = true;
        const qBadge = root.querySelector('#quiz-badge');
        qBadge.className = 'badge badge-done';
        qBadge.innerHTML = `&#10003; Passed (${quizResult.percentage}%)`;
      }
      if (quizResult.xp_awarded > 0) {
        state.user.xp += quizResult.xp_awarded;
        showToast(`+${quizResult.xp_awarded} XP from quiz!`, 'success');
        notify();
      }
      (quizResult.new_badges || []).forEach((b) => showToast(`Badge Unlocked: ${b.title}!`, 'success'));
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  retryBtn.addEventListener('click', () => {
    quizForm.reset();
    quizForm.querySelectorAll('.quiz-q-feedback').forEach((el) => { el.innerHTML = ''; });
    scoreSummary.textContent = '';
    retryBtn.style.display = 'none';
  });

  // Mark Lesson Complete
  root.querySelector('#complete-lesson-btn').addEventListener('click', async () => {
    if (!state.user) {
      navigate('/login');
      return;
    }
    try {
      const res = await api.completeLesson(lesson.id);
      lessonDone = true;
      const btn = root.querySelector('#complete-lesson-btn');
      btn.className = 'btn btn-success';
      btn.innerHTML = '&#10003; Lesson Completed';
      const stBadge = root.querySelector('#lesson-status-badge');
      stBadge.className = 'badge badge-done';
      stBadge.innerHTML = '&#10003; Completed';

      if (res.xp_awarded > 0) {
        state.user.xp += res.xp_awarded;
        showToast(`Lesson Completed! +${res.xp_awarded} XP earned!`, 'success');
        notify();
      } else {
        showToast('Lesson already completed!', 'success');
      }
      (res.new_badges || []).forEach((b) => showToast(`Badge Unlocked: ${b.title}!`, 'success'));
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  return () => {
    if (editorCtrl) editorCtrl.destroy();
  };
}
