# 10 — Known Issues and Lessons

## 1. Starlette TemplateResponse compatibility

A previous build used an outdated signature and caused:

`TypeError: unhashable type: 'dict'`

Use the installed Starlette-compatible signature and cover template routes with tests.

## 2. Static asset mismatch/cache

A template, CSS, and JavaScript version mismatch caused broken navigation styling and duplicate layout behavior.

Lesson:

- version asset filenames
- update template references
- rebuild
- hard refresh
- verify static asset HTTP 200

## 3. Done item remained in Eisenhower [FIXED - 2026-06]

Root cause:

`renderMatrix()` used all items instead of active items.

Fix baseline:

- helper `activeItems(module)`
- Matrix and Timebox use active items

Codex must add regression tests so this never returns.

## 4. Regex patch fragility

A deployment patch failed because it depended on an exact source format.

Lesson:

- prefer editing source directly
- use AST/structured changes when possible
- verify active asset actually referenced by template

## 5. Docker volume risk

Never run:

`docker compose down -v`

This removes persistent data.

## 6. Category semantic drift

Using `Sizing` and `Proof of Concept` as categories created ambiguity because both may be Project or Activity.

Fix product rule:

- Category = context
- Work Type = Sizing, POC, Meeting, etc.
- Project/Activity = scale and structure

## 7. Null pointer on conditional DOM rendering [FIXED - 2026-06-25]

Root cause:
Event listeners (`onsubmit`, `onclick`) and DOM manipulation (`innerHTML`) were bound blindly to DOM IDs that only exist when a specific layout mode is active. This caused `TypeError: Cannot set properties of null` and crashed the page.

Fix baseline:
- Always wrap DOM lookups with existence checks: `const el = $('#id'); if (el) { el.onclick = ... }`

Lesson:
- Be careful with UI components that conditionally render parts of the DOM.
- When fixing syntax errors, ensure brace matching doesn't accidentally group top-level functions inside block scopes.
- Always implement cache-busting `?v=[version]` on static assets because Cloudflare caches Javascript aggressively.

## 8. AI Plan JSON Schema Rejection [FIXED - 2026-06-25]

Root cause:
The system prompt for AI Plan My Day did not explicitly restrict the JSON structure of objects inside the `actions` array. The AI sometimes wrapped the action payload inside a nested `data` object with a `type` key (e.g., `{"type": "create_task", "data": {...}}`), which caused `normalize_plan_action` to return `None` due to missing top-level keys like `title`.

Fix baseline:
- Updated the `system_prompt` in `call_deepseek_day_plan` to strictly forbid nested `data` objects and mandate flat JSON structures with the `action` key.
- Added a fallback layer in `normalize_plan_action` to automatically extract and flatten the nested `data` payload if the AI still disobeys.

Lesson:
- LLMs require extremely explicit structural formatting boundaries. A schema shape hint like `actions:[object]` is too vague; precise object property enforcement ("flat object only") must be stated.
