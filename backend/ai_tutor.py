"""Patient, beginner-friendly AI Python Tutor (optional LLM API + smart local pedagogical engine)."""

from __future__ import annotations

import ast
import json
import random
import re
import urllib.error
import urllib.request
from typing import Any

from .config import GEMINI_API_KEY, OPENAI_API_KEY

CONCEPT_KNOWLEDGE: list[tuple[list[str], dict[str, str]]] = [
    (
        ["variable", "variables", "store", "assign"],
        {
            "title": "Variables",
            "simple": "A **variable** is simply a labeled box where Python keeps information (like a name or score) so you can use it later.",
            "analogy": "Imagine putting a sticker saying `age` on a jar and dropping `20` inside. Whenever you say `age`, Python opens that jar.",
            "example": "name = 'Alex'\nage = 20\nprint(name, 'is', age)",
        },
    ),
    (
        ["print", "output", "display"],
        {
            "title": "print()",
            "simple": "`print()` displays words, numbers, or calculation results on the screen so you can see what your program is doing.",
            "analogy": "Think of `print()` like a loudspeaker announcing a message to the user.",
            "example": "print('Hello!')\nprint('2 + 3 =', 2 + 3)",
        },
    ),
    (
        ["input", "ask user", "type"],
        {
            "title": "input() & Type Conversion",
            "simple": "`input()` pauses the program and lets the user type an answer. Remember: `input()` ALWAYS returns text (a string), so wrap it in `int()` or `float()` when you need a number!",
            "analogy": "Like a waiter writing your order on a notepad—they get words first, then turn '2' into the number 2 when adding up the bill.",
            "example": "age = int(input('How old are you? '))\nprint('Next year:', age + 1)",
        },
    ),
    (
        ["if", "elif", "else", "condition", "decision"],
        {
            "title": "if / elif / else Conditions",
            "simple": "Conditions let your code choose different paths depending on whether a check is `True` or `False`. Always end the condition line with `:` and indent the lines inside with 4 spaces.",
            "analogy": "Like a traffic light: IF green -> Go. ELIF yellow -> Slow down. ELSE -> Stop.",
            "example": "temp = 28\nif temp > 25:\n    print('Sunny & warm!')\nelse:\n    print('Grab a jacket!')",
        },
    ),
    (
        ["loop", "for ", "while ", "range", "repeat", "break", "continue"],
        {
            "title": "Loops (for & while)",
            "simple": "A `for` loop repeats an action for each item in a list or `range()`. A `while` loop keeps repeating as long as a condition stays `True` (be sure to update your counter so it doesn't loop forever!).",
            "analogy": "`for` is like checking 5 grocery items on a list. `while` is like stirring soup until it boils.",
            "example": "for i in range(1, 4):\n    print('Round', i)",
        },
    ),
    (
        ["list", "tuple", "set", "dict", "dictionary", "slice", "index"],
        {
            "title": "Data Structures (Lists, Tuples, Sets, Dicts)",
            "simple": "- **List `[1, 2]`**: ordered & changeable.\n- **Tuple `(1, 2)`**: ordered & locked (cannot edit).\n- **Set `{1, 2}`**: unique items only (no duplicates).\n- **Dictionary `{'a': 1}`**: labeled `key: value` pairs.",
            "analogy": "List = shopping list; Tuple = carved stone; Set = guest list with no duplicates; Dictionary = phonebook.",
            "example": "scores = {'Maya': 95, 'Leo': 88}\nprint(scores['Maya'])",
        },
    ),
    (
        ["function", "def ", "return", "parameter", "argument", "lambda", "scope"],
        {
            "title": "Functions (def & return)",
            "simple": "A function is a reusable mini-program you define once with `def name(inputs):` and run anytime with `name(...)`. Use `return` to hand a result back so your program can store it!",
            "analogy": "A blender button: put fruit in (parameters), press Blend (call function), get a smoothie back (`return`).",
            "example": "def add(a, b):\n    return a + b\n\nprint(add(3, 4))",
        },
    ),
    (
        ["try", "except", "finally", "error", "exception", "file", "open("],
        {
            "title": "Error Handling & Files",
            "simple": "Wrap risky code (like `int(user_text)` or dividing) inside `try:` and catch problems nicely in `except ValueError:`. Use `with open(filename, 'r') as f:` to read files safely.",
            "analogy": "`try/except` is a safety net under a tightrope walker—a slip doesn't end the whole show!",
            "example": "try:\n    n = int('abc')\nexcept ValueError:\n    print('Please enter digits only!')",
        },
    ),
    (
        ["class", "object", "__init__", "self", "inherit", "oop", "encapsul", "polymorph"],
        {
            "title": "Object-Oriented Programming (Classes & Objects)",
            "simple": "A `class` is a blueprint, and objects are real items made from it. `__init__(self, ...)` sets up each new object, and `self` always refers to 'this specific object right here'.",
            "analogy": "Cookie cutter = `class`. Each stamped cookie = an `object`.",
            "example": "class Dog:\n    def __init__(self, name):\n        self.name = name\n    def bark(self):\n        print(self.name, 'says Woof!')\n\nDog('Rex').bark()",
        },
    ),
]


def _diagnose_code(code: str) -> list[str]:
    """Inspect user Python code using AST + beginner heuristics and produce gentle hints."""
    hints: list[str] = []
    stripped = code.strip()
    if not stripped:
        return []

    lines = code.splitlines()
    for idx, line in enumerate(lines, start=1):
        s = line.strip()
        if not s or s.startswith("#"):
            continue
        if re.match(r"^(if|elif|else|for|while|def|class|try|except|finally)\b", s) and not s.endswith(":"):
            hints.append(f"Line {idx} (`{s}`) looks like a block header—did you remember to put a colon `:` at the very end?")
        if re.match(r"^(if|elif|while)\b.*[^=!<>]=[^=]", s):
            hints.append(f"On line {idx}, check if you used single `=` instead of double `==` for comparison.")
        if "Print(" in s:
            hints.append(f"On line {idx}, Python is case-sensitive: use lowercase `print(...)` instead of `Print(...)`.")

    try:
        ast.parse(code)
    except IndentationError as exc:
        hints.append(
            f"Indentation check near line {exc.lineno}: make sure lines inside `if`, `for`, `while`, or `def` are indented consistently with 4 spaces."
        )
    except SyntaxError as exc:
        msg = exc.msg or "syntax issue"
        if "EOL" in msg or "unterminated string" in msg:
            hints.append(f"Near line {exc.lineno}: a string quote (`'` or `\"`) was opened but not closed.")
        elif "was never closed" in msg or "unexpected EOF" in msg:
            hints.append(f"Near line {exc.lineno}: check for a missing closing parenthesis `)`, bracket `]`, or quote.")
        else:
            hints.append(f"Syntax hint near line {exc.lineno}: `{exc.text.strip() if exc.text else ''}` ({msg}). Check colons, quotes, and matching brackets.")
    return hints


def _explain_code_line_by_line(code: str) -> str:
    """Produce a plain-English line-by-line walkthrough for a short snippet."""
    lines = [ln for ln in code.splitlines() if ln.strip()]
    if not lines:
        return "Paste a few lines of Python code and I'll walk through every single line with you!"
    out = ["Here is what your code does, line by line:"]
    for idx, raw in enumerate(lines[:15], start=1):
        s = raw.strip()
        if s.startswith("#"):
            desc = "A comment for humans—Python skips this line."
        elif s.startswith("print("):
            desc = "Displays the value inside `print(...)` on the screen."
        elif s.startswith("def "):
            desc = "Defines a reusable function (the code inside runs when you call it)."
        elif s.startswith("return "):
            desc = "Sends a result back from the function to wherever it was called."
        elif s.startswith("if "):
            desc = "Checks a condition—runs the indented lines below only if it is `True`."
        elif s.startswith("elif "):
            desc = "Backup check—runs only if the earlier `if`/`elif` conditions were `False`."
        elif s.startswith("else:"):
            desc = "Fallback block—runs when all previous conditions were `False`."
        elif s.startswith("for "):
            desc = "Starts a loop that repeats once for each item in the sequence."
        elif s.startswith("while "):
            desc = "Repeats the indented block as long as the condition stays `True`."
        elif s.startswith("class "):
            desc = "Creates a new class blueprint for building objects."
        elif "input(" in s:
            desc = "Pauses to ask the user a question and saves what they type."
        elif "=" in s and not ("==" in s or "!=" in s or ">=" in s or "<=" in s):
            var_name = s.split("=", 1)[0].strip()
            desc = f"Stores a value inside the variable `{var_name}`."
        else:
            desc = "Runs this Python instruction."
        out.append(f"{idx}. `{s}` — {desc}")
    return "\n".join(out)


def _generate_extra_question(topic_hint: str) -> str:
    bank = [
        (
            "Here is a quick practice question:\n\n"
            "What will this code print?\n```python\nx = 4\ny = 3\nprint(x + y * 2)\n```\n"
            "Reply with your guess and why—I won't spoil the answer yet!"
        ),
        (
            "Try this mini-challenge:\n\n"
            "Write a 3-line loop using `range(1, 5)` that prints `1, 2, 3, 4` multiplied by `10` (so `10`, `20`, `30`, `40`).\n"
            "Paste your attempt here if you want a hint!"
        ),
        (
            "Spot-the-bug challenge:\n\n"
            "Why won't this greet the user properly?\n```python\nage = input('Age: ')\nprint(age + 1)\n```\n"
            "Hint: Think about what data type `input()` returns!"
        ),
    ]
    if "list" in topic_hint or "dict" in topic_hint:
        return (
            "Data structures practice:\n\n"
            "Given `colors = ['red', 'blue', 'green']`, how would you print `'green'` using negative indexing, and add `'yellow'` to the end?"
        )
    if "func" in topic_hint or "def" in topic_hint:
        return (
            "Functions practice:\n\n"
            "Write a function `greet(name='Friend')` that returns `'Hello, ' + name`. What happens when you call `greet()` with nothing inside `()`?"
        )
    return random.choice(bank)


def _call_external_llm(system_prompt: str, user_prompt: str) -> str | None:
    """Optionally call Gemini or OpenAI if an API key is configured in environment."""
    if GEMINI_API_KEY:
        try:
            url = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-2.0-flash:generateContent?key={GEMINI_API_KEY}"
            )
            payload = {
                "system_instruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return data["candidates"][0]["content"]["parts"][0]["text"]
        except (urllib.error.URLError, KeyError, IndexError, TimeoutError):
            pass

    if OPENAI_API_KEY:
        try:
            payload = {
                "model": "gpt-4o-mini",
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": 0.5,
            }
            req = urllib.request.Request(
                "https://api.openai.com/v1/chat/completions",
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {OPENAI_API_KEY}",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return data["choices"][0]["message"]["content"]
        except (urllib.error.URLError, KeyError, IndexError, TimeoutError):
            pass
    return None


def generate_tutor_reply(
    message: str,
    code: str = "",
    error_text: str = "",
    lesson_title: str = "",
    ai_level: str = "absolute_beginner",
) -> dict[str, Any]:
    """Generate a patient, level-adapted Python tutor response."""
    tone_note = {
        "absolute_beginner": "Use super simple English, zero unexplained jargon, and warm encouragement.",
        "curious_learner": "Explain clearly with practical examples and gentle nudges.",
        "intermediate": "Give concise explanations, edge-case tips, and clean Pythonic style.",
    }.get(ai_level, "Use super simple English and warm encouragement.")

    system_prompt = (
        "You are PyHero Tutor, a patient, encouraging 24/7 personal Python programming teacher. "
        f"{tone_note} Never make the student feel bad for asking basic questions. "
        "When helping debug or solve an exercise, give clear hints first rather than dumping the full solution right away."
    )

    full_user_prompt = f"Lesson context: {lesson_title or 'General Python'}\nQuestion: {message}"
    if code.strip():
        full_user_prompt += f"\nStudent code:\n```python\n{code}\n```"
    if error_text.strip():
        full_user_prompt += f"\nError seen:\n{error_text}"

    llm_answer = _call_external_llm(system_prompt, full_user_prompt)
    if llm_answer:
        return {"reply": llm_answer, "mode": "llm"}

    lower = message.lower()
    parts: list[str] = []

    if any(w in lower for w in ["sorry", "stupid", "dumb", "embarrassed", "confused", "lost"]):
        parts.append("There is **zero** reason to feel embarrassed—every single Python developer started at line 1, and asking basic questions is the fastest way to learn!")

    if error_text.strip():
        parts.append(_translate_error_message(error_text))

    if code.strip():
        diag = _diagnose_code(code)
        if diag:
            parts.append("**Gentle Debugging Hints (try fixing these step-by-step):**\n" + "\n".join(f"- {h}" for h in diag))
        if any(k in lower for k in ["explain", "line by line", "what does", "walk", "understand"]):
            parts.append(_explain_code_line_by_line(code))
        elif not diag and not error_text.strip():
            parts.append("Your code syntax looks valid! Let's walk through what it does:\n" + _explain_code_line_by_line(code))

    if any(k in lower for k in ["practice", "quiz", "question", "challenge", "test me", "more exercise"]):
        parts.append(_generate_extra_question(lower + " " + lesson_title.lower()))

    if any(k in lower for k in ["hint", "stuck", "help me solve"]) and not code.strip():
        parts.append(
            "Here's a quick tip without spoiling the answer: break the problem into 2 tiny steps—first check what inputs/variables you have, then write just one `print()` to test your first step. Paste your code here anytime and I'll give you a targeted nudge!"
        )

    matched_concepts: list[dict[str, str]] = []
    search_blob = f"{lower} {lesson_title.lower()}" if len(parts) == 0 else lower
    for keywords, info in CONCEPT_KNOWLEDGE:
        if any(kw in search_blob for kw in keywords):
            matched_concepts.append(info)
            if len(matched_concepts) >= 1:
                break

    if matched_concepts:
        c = matched_concepts[0]
        parts.append(
            f"**{c['title']} in Plain English:**\n{c['simple']}\n\n"
            f"**Real-life analogy:** {c['analogy']}\n\n"
            f"**Quick example:**\n```python\n{c['example']}\n```"
        )

    if not parts:
        parts.append(
            "Great question! Tell me a little more about what you're trying to do—or paste your Python code and any error message—and we'll walk through it together step by step.\n\n"
            "You can also ask me:\n"
            "- *\"Explain loops in simple English\"*\n"
            "- *\"Why is my code giving an error?\"*\n"
            "- *\"Explain this code line by line\"*\n"
            "- *\"Give me an extra practice question\"*"
        )

    return {"reply": "\n\n".join(parts), "mode": "pedagogical_engine"}


def _translate_error_message(error_text: str) -> str:
    """Turn scary Python tracebacks into friendly beginner guidance."""
    err = error_text.strip()
    if "SyntaxError" in err:
        return "**What happened (`SyntaxError`):** Python couldn't read a line because of a typo in punctuation—check for missing quotes (`'` or `\"`), a missing colon `:` at the end of `if`/`for`/`def`, or an unclosed `(`."
    if "IndentationError" in err:
        return "**What happened (`IndentationError`):** Python uses spaces at the start of lines to group code. Make sure lines inside an `if`, loop, or function all line up with 4 spaces."
    if "NameError" in err:
        return "**What happened (`NameError`):** You used a name that Python hasn't seen yet! Check for spelling/capitalization mistakes (e.g., `Print` instead of `print`), or missing quotes around plain text."
    if "TypeError" in err:
        return "**What happened (`TypeError`):** Two incompatible types got mixed (for example, adding text `'Age: ' + 20`). Try converting with `str(...)` or `int(...)`, or use a comma in `print('Age:', 20)`."
    if "ValueError" in err:
        return "**What happened (`ValueError`):** A function got the right type, but an unusable value—like `int('hello')`, because `'hello'` isn't digits."
    if "IndexError" in err:
        return "**What happened (`IndexError`):** You asked for an item position that doesn't exist in that list (remember Python starts counting at `0`!)."
    if "KeyError" in err:
        return "**What happened (`KeyError`):** That key isn't in your dictionary. Try `.get(key, default)` to check safely."
    if "ZeroDivisionError" in err:
        return "**What happened (`ZeroDivisionError`):** Math doesn't allow dividing by `0`—add an `if divisor == 0:` check first!"
    return f"**About that error:** `{err.splitlines()[-1]}` — check the line number mentioned and make sure your spelling, types, and punctuation match!"
