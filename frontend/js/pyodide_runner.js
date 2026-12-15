/**
 * Sandboxed WebAssembly Python Execution Engine (Pyodide).
 * Runs 100% inside the browser sandbox—never executes arbitrary user code on the server.
 */

let pyodidePromise = null;
let pyodideInstance = null;
const statusListeners = new Set();

export function getPyodideStatus() {
  if (pyodideInstance) return 'ready';
  if (pyodidePromise) return 'loading';
  return 'idle';
}

export function onPyodideStatus(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

function emitStatus(status) {
  statusListeners.forEach((fn) => fn(status));
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    if (typeof window.loadPyodide === 'function') {
      resolve();
      return;
    }
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Python sandbox script.')), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Python WebAssembly sandbox script could not be loaded. Check your internet connection.'));
    document.head.appendChild(s);
  });
}

export async function ensurePyodide() {
  if (pyodideInstance) return pyodideInstance;
  if (!pyodidePromise) {
    emitStatus('loading');
    pyodidePromise = (async () => {
      await loadScriptOnce('https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js');
      const py = await window.loadPyodide({
        indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/',
      });
      pyodideInstance = py;
      emitStatus('ready');
      return py;
    })().catch((err) => {
      pyodidePromise = null;
      emitStatus('error');
      throw err;
    });
  }
  return pyodidePromise;
}

export function explainPythonError(errText) {
  const s = String(errText || '');
  if (s.includes('SyntaxError')) {
    return "Beginner Tip (SyntaxError): Python spotted a punctuation typo—check for missing quotes (' or \"), a missing colon (:) after if/for/def, or an unclosed parenthesis ().";
  }
  if (s.includes('IndentationError')) {
    return "Beginner Tip (IndentationError): Lines inside an if, loop, or function must all line up neatly with 4 spaces at the start.";
  }
  if (s.includes('NameError')) {
    return "Beginner Tip (NameError): You used a variable or command name Python doesn't recognize yet. Check spelling, capital letters (use lowercase print), or missing quotes around text.";
  }
  if (s.includes('TypeError')) {
    return "Beginner Tip (TypeError): You mixed two incompatible types (for example, adding text + number like 'Age: ' + 20). Try str(20) or use a comma in print('Age:', 20).";
  }
  if (s.includes('ValueError')) {
    return "Beginner Tip (ValueError): You passed text that can't be converted (like int('hello')). Make sure only digits are inside int(...).";
  }
  if (s.includes('ZeroDivisionError')) {
    return "Beginner Tip (ZeroDivisionError): You tried dividing by zero! Check your divisor before dividing.";
  }
  if (s.includes('IndexError')) {
    return "Beginner Tip (IndexError): You asked for a list position that doesn't exist. Remember Python starts counting at 0!";
  }
  if (s.includes('KeyError')) {
    return "Beginner Tip (KeyError): That key wasn't found in the dictionary. Try my_dict.get('key') instead.";
  }
  return 'Beginner Tip: Read the last line of the error message and check the line number mentioned above.';
}

export async function runPythonCode(code, stdinLines = []) {
  const py = await ensurePyodide();

  const inputsQueue = Array.isArray(stdinLines)
    ? [...stdinLines]
    : String(stdinLines || '')
        .split('\n')
        .filter((x, i, arr) => i < arr.length - 1 || x !== '');

  let stdout = '';
  let stderr = '';

  py.globals.set('__pyhero_code', code);
  py.globals.set('__pyhero_inputs', py.toPy(inputsQueue));

  // Custom interactive input() helper inside Pyodide
  py.globals.set('__pyhero_prompt', (promptText) => {
    const label = String(promptText || 'Enter input:');
    if (inputsQueue.length > 0) {
      const val = String(inputsQueue.shift());
      stdout += `${label}${val}\n`;
      return val;
    }
    const typed = window.prompt(label, '');
    const result = typed === null ? '' : typed;
    stdout += `${label}${result}\n`;
    return result;
  });

  const runnerScript = `
import sys, io, builtins, traceback

_buf_out = io.StringIO()
_buf_err = io.StringIO()
_orig_out, _orig_err, _orig_input = sys.stdout, sys.stderr, builtins.input
sys.stdout = _buf_out
sys.stderr = _buf_err
builtins.input = lambda prompt='': __pyhero_prompt(prompt)

_ns = {}
_ok = True
_err_msg = ''
try:
    exec(__pyhero_code, _ns)
except Exception:
    _ok = False
    _err_msg = traceback.format_exc()
finally:
    sys.stdout = _orig_out
    sys.stderr = _orig_err
    builtins.input = _orig_input

(_ok, _buf_out.getvalue(), _buf_err.getvalue(), _err_msg)
`;

  const resultProxy = await py.runPythonAsync(runnerScript);
  const [ok, capOut, capErr, errMsg] = resultProxy.toJs();
  resultProxy.destroy();

  const fullStdout = stdout + (capOut || '');
  const fullError = (capErr || '') + (errMsg || '');

  return {
    ok: Boolean(ok),
    stdout: fullStdout,
    error: fullError.trim(),
    friendlyTip: fullError.trim() ? explainPythonError(fullError) : '',
  };
}
