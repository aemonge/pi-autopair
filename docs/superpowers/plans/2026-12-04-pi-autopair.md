# pi-autopair Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** A pi extension that auto-closes brackets, quotes and ```` ``` ```` fences in the prompt editor and composes with `pi-vim-editor`.

**Architecture:** A pure `decide()` turns (text, cursor, key) into an action; `patch()` wraps an editor instance's `handleInput` and performs the action with pi's public editor API plus synthesized cursor keys; `autopair.ts` registers a factory that decorates whatever editor came before it. No private state, no dependencies.

**Tech Stack:** TypeScript run by pi's jiti loader (pi 1.6.0), `@earendil-works/pi-coding-agent` + `@earendil-works/pi-tui` as peers, `node --test` (Node ≥ 22.18 type stripping; local Node is 24).

**Spec:** `docs/superpowers/specs/2026-12-04-pi-autopair-design.md`

## Global Constraints

- No new dependencies; host packages are `peerDependencies` with `"*"`.
- No build step, no git operations, no edits outside the files listed in each task, nothing under `~/.pi/agent`.
- Tests live in `tests/`, never in `extensions/` (pi loads every `.ts` there as an extension unless the `pi.extensions` manifest says otherwise).
- Key sequences: right `"\x1b[C"`, left `"\x1b[D"`, up `"\x1b[A"`, end `"\x1b[F"`, delete `"\x1b[3~"`. Backspace bytes: `"\x7f"`, `"\x08"`.
- Keybinding ids: `tui.editor.cursorRight`, `tui.editor.cursorLeft`, `tui.editor.cursorUp`, `tui.editor.cursorLineEnd`, `tui.editor.deleteCharForward`.
- Rule order in `decide`: backspace → single-key check → fence → skip-over → quote-after-word → pair.
- Reference (read-only): pi-vim-editor at `~/.pi/agent/npm/node_modules/pi-vim-editor/src/index.ts` is the decorate-in-place precedent; `CustomEditor` d.ts under the pi install at `dist/modes/interactive/components/custom-editor.d.ts`.

## Review Focus

1. Bracketed paste containing `(` must stay untouched, even when a chunk boundary isolates `(` as a single key — `decide` case "paste and escape sequences are ignored" and `patch` case "paste chunks pass through untouched" (Task 1).
2. A user who rebound `left`/`up`/`end`/`delete`/`right` must still get correct text and never a half-delete — `patch` cases "…when … rebound" (Task 1).
3. Fence typed with leading spaces, or on a line other than the first — `decide` cases "third backtick opening a line is a fence" and "multi-line cursor" (Task 1).
4. Quote after a word char must not pair; after punctuation it must — `decide` cases "quote after word char is plain" / "quote after punctuation pairs" (Task 1).
5. Autocomplete open while typing a pair key must behave as pi normally would — the opener goes through the original handler: `patch` case "pair: opener via original…" (Task 1), confirmed live in Task 3.

---

### Task 1: Pairing rules and editor patch (pure, tested)

**Files:**

- Create: `extensions/core.ts`
- Create: `tests/core.test.ts`

**Interfaces:**

- Produces: `type Action = { type: "pair"; close: string } | { type: "fence" } | { type: "skip" } | { type: "deletePair" } | { type: "none" }`
- Produces: `decide(text: string, cursor: { line: number; col: number }, data: string): Action`
- Produces: `type Pairable = { getText(): string; getCursor(): { line: number; col: number }; insertTextAtCursor(text: string): void; handleInput(data: string): void }`
- Produces: `type Keybindings = { matches(data: string, id: string): boolean }`
- Produces: `patch(editor: Pairable, kb: Keybindings): void` — replaces `editor.handleInput` in place; the original is reached through a bound reference captured before replacement.

- [x] **Step 1: Write the failing tests** in `tests/core.test.ts` (import `../extensions/core.ts`; `node:test` + `node:assert/strict`). Table-drive `decide` with `[name, text, cursor, data, expected]`:

| name | text | cursor | data | expected |
|---|---|---|---|---|
| open bracket pairs | `""` | 0,0 | `(` | `{type:"pair",close:")"}` |
| open bracket pairs | `"a"` | 0,1 | `[` | `{type:"pair",close:"]"}` |
| open bracket pairs | `""` | 0,0 | `{` | `{type:"pair",close:"}"}` |
| quote pairs at start | `""` | 0,0 | `"` | `{type:"pair",close:"\""}` |
| quote after word char is plain | `"foo"` | 0,3 | `"` / `'` / `` ` `` | `{type:"none"}` |
| quote after punctuation pairs | `"foo "` | 0,4 | `"` | `{type:"pair",close:"\""}` |
| quote after punctuation pairs | `"("` | 0,1 | `'` | `{type:"pair",close:"'"}` |
| typing closer ahead steps over | `"()"` | 0,1 | `)` | `{type:"skip"}` |
| typing closer ahead steps over | `"[]"` | 0,1 | `]` | `{type:"skip"}` |
| typing closer ahead steps over | `"\"\""` | 0,1 | `"` | `{type:"skip"}` |
| typing closer ahead steps over | `` "``x" `` | 0,1 | `` ` `` | `{type:"skip"}` |
| typing closer with nothing ahead is plain | `"(a"` | 0,2 | `)` | `{type:"none"}` |
| opener ahead still pairs | `"(("` | 0,1 | `(` | `{type:"pair",close:")"}` |
| third backtick opening a line is a fence | `` "``" `` | 0,2 | `` ` `` | `{type:"fence"}` |
| third backtick opening a line is a fence | `` "  ``" `` | 0,4 | `` ` `` | `{type:"fence"}` |
| third backtick mid-line is a quote | `` "a``" `` | 0,3 | `` ` `` | `{type:"pair",close:"\`"}` |
| multi-line cursor | `"(\n)"` | 1,0 | `)` | `{type:"skip"}` |
| backspace on empty pair deletes both | `"()"` | 0,1 | `\x7f` | `{type:"deletePair"}` |
| backspace on empty pair deletes both | `"\"\""` | 0,1 | `\x08` | `{type:"deletePair"}` |
| backspace elsewhere is plain | `"(a)"` | 0,2 | `\x7f` | `{type:"none"}` |
| backspace elsewhere is plain | `"ab"` | 0,1 | `\x7f` | `{type:"none"}` |
| backspace elsewhere is plain | `"("` | 0,1 | `\x7f` | `{type:"none"}` |
| paste and escape sequences are ignored | `""` | 0,0 | `\x1b[200~(\x1b[201~` | `{type:"none"}` |
| paste and escape sequences are ignored | `""` | 0,0 | `\x1b[A` | `{type:"none"}` |
| paste and escape sequences are ignored | `""` | 0,0 | `ab` | `{type:"none"}` |

  Then test `patch` with a recording fake: editor `{ calls: string[]; getText: () => text; getCursor: () => cursor; insertTextAtCursor: t => calls.push("insert:" + t); handleInput: d => calls.push("key:" + JSON.stringify(d)) }` and `kb = { matches: (_seq, id) => allowed.includes(id) }`, `ALL` = the five ids above. Expected `calls` arrays:

| case | text, cursor, data | allowed | calls |
|---|---|---|---|
| pair: opener via original, closer inserted, then left | `""`,0,0, `(` | ALL | `["key:\"(\"", "insert:)", "key:\"\\x1b[D\""]` |
| fence: opener, newline + closing fence, up, end | `` "``" ``,0,2, `` ` `` | ALL | `["key:\"`\"", "insert:\\n```", "key:\"\\x1b[A\"", "key:\"\\x1b[F\""]` |
| skip: right only | `"()"`,0,1, `)` | ALL | `["key:\"\\x1b[C\""]` |
| skip when right rebound inserts the char | `"()"`,0,1, `)` | none | `["key:\")\""]` |
| deletePair: forward delete then backspace | `"()"`,0,1, `\x7f` | ALL | `["key:\"\\x1b[3~\"", "key:\"\\x7f\""]` |
| deletePair when delete rebound is a plain backspace | `"()"`,0,1, `\x7f` | none | `["key:\"\\x7f\""]` |
| pair when left rebound leaves the cursor at the end | `""`,0,0, `(` | none | `["key:\"(\"", "insert:)"]` |
| fence when up rebound sends no end | `` "``" ``,0,2, `` ` `` | none | `["key:\"`\"", "insert:\\n```"]` |
| paste chunks pass through untouched | chunks `\x1b[200~`, `(`, `)\x1b[201~`, then a fresh `(` at `""`,0,0 | ALL | three pass-through keys only, then the normal pair sequence |
| unhandled keys pass through | `"ab"`,0,2, `c` and `\x7f` | ALL | `["key:\"c\""]` then `["key:\"\\x7f\""]` |

- [x] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/core.test.ts`
Expected: FAIL — cannot find module `extensions/core.ts`.

- [x] **Step 3: Implement `decide` in `extensions/core.ts`**

No imports. Openers map: `(`→`)`, `[`→`]`, `{`→`}`, `"`→`"`, `'`→`'`, `` ` ``→`` ` ``; quotes are the three whose closer equals the opener. Apply the rules in the Global Constraints order; `line` is `text.split("\n")[cursor.line] ?? ""`; "word char" is `/\w$/` on the text before the cursor; fence means before-cursor ends with `` `` `` and everything before those two chars is whitespace only.

- [x] **Step 4: Implement `patch` in `extensions/core.ts`**

Signature per Interfaces. Capture `orig = editor.handleInput.bind(editor)` first. Helper `step(seq, id)` returns `kb.matches(seq, id)` and calls `orig(seq)` when true. Mapping: `none` → `orig(data)`; `skip` → `step(RIGHT, …cursorRight)` else `orig(data)`; `deletePair` → `step(DELETE, …deleteCharForward)` then `orig(data)`, or just `orig(data)` if the step was refused; `pair` → `orig(data)`, `editor.insertTextAtCursor(close)`, `step(LEFT, …cursorLeft)`; `fence` → `orig(data)`, `editor.insertTextAtCursor("\n```")`, `step(UP, …cursorUp)` and only then `step(END, …cursorLineEnd)`. Before `decide`, track bracketed paste chunk by chunk (mirrors pi-vim-editor `attach.ts`): with `PASTE_START = "\x1b[200~"`, `PASTE_END = "\x1b[201~"` and a closure flag `pasting` (false), when `pasting || data.includes(PASTE_START)` set `pasting = data.lastIndexOf(PASTE_START) > data.lastIndexOf(PASTE_END) || (pasting && !data.includes(PASTE_END))` and `return orig(data)` untouched.

- [x] **Step 5: Run the tests to verify they pass**

Run: `node --test tests/core.test.ts`
Expected: PASS, all tests green.

---

### Task 2: pi glue, package manifest, README

**Files:**

- Create: `extensions/autopair.ts`
- Create: `package.json`
- Create: `README.md`

**Interfaces:**

- Consumes: `decide`, `patch` from Task 1 (import as `./core.js`, the jiti convention pi-vim-editor uses).
- Produces: default export `function (pi: ExtensionAPI): void`.

- [x] **Step 1: Write `extensions/autopair.ts`**

Imports: `CustomEditor`, `type ExtensionAPI` from `@earendil-works/pi-coding-agent`. In `pi.on("session_start", (_event, ctx) => …)`: return when `ctx.mode !== "tui"`; `const previous = ctx.ui.getEditorComponent()`; return when `previous` already carries `OURS = Symbol.for("pi-autopair.factory")`; register a factory `(tui, theme, keybindings) => { const editor = previous?.(tui, theme, keybindings) ?? new CustomEditor(tui, theme, keybindings, { embedWorkingStatus: true }); if (typeof editor.getText === "function" && typeof editor.insertTextAtCursor === "function") patch(editor, keybindings); else ctx.ui.notify("pi-autopair doesn't support this editor; auto-closing is off.", "warning"); return editor; }` marked with `Object.assign(factory, { [OURS]: true })`. One `shortcut:` comment on the cursor steps pointing at the missing public `setCursor`.

- [x] **Step 2: Write `package.json`**

`name: "pi-autopair"`, `version: "0.1.0"`, `description: "Auto-close brackets, quotes and ``` fences in Pi's prompt editor; composes with pi-vim-editor."`, `type: "module"`, `keywords: ["pi-package", "pi-extension"]`, `license: "MIT"`, `engines: { node: ">=22.18" }`, `peerDependencies: { "@earendil-works/pi-coding-agent": "*", "@earendil-works/pi-tui": "*" }`, `pi: { extensions: ["./extensions/autopair.ts"] }`.

- [x] **Step 3: Write `README.md`** (≤ 25 lines)

What it does (the six Goals bullets), install (`pi install <this path>`), the load-order note (must come before `npm:pi-vim-editor`), the keybinding caveat, and "not supported" (the Non-goals).

- [x] **Step 4: Verify**

Run: `node --test tests/core.test.ts` → PASS.
Run: `node --check extensions/autopair.ts` → no output, exit 0.
Run: `echo | timeout 60 pi -e /home/aemonge/projects/pi-autopair --mode rpc 2>&1 | grep -c 'Failed to load extension'` → `0` (pi reports load failures on stderr as `Failed to load extension`; `extension_error` only covers runtime errors. The command's own exit code is 1 by design: EOF on stdin).

---

### Task 3: Install, order, hand-off

**Files:** none in the repo; `~/.pi/agent/settings.json` only.

- [x] `reviewer` signs off (two passes: approve; no Critical or Important open).
- [x] Load smoke through pi's real jiti loader: `Failed to load extension` count `0`.
- Root cause of "Not working": the package was never declared. Inside the Devbox sandbox `~/.pi/agent/settings.json` is bind-mounted read-only and `pi install` prints "Installed" without persisting; later, outside Devbox, `pi install` appended `"../../projects/pi-autopair"` (relative, like the other local packages) as the **last** `packages` entry. Moved to **first** in `packages` (`pi list` confirms; `echo | pi --mode rpc` shows 0 load failures, 0 extension errors). First, because `npm:pi-vim-editor` is loaded lazily by `pi-lazy-packages` during its own `session_start`, so it must find this factory already registered; `pi-stardeck`'s `working-line.ts` then wraps the chain in place (its replacement editor, `pi-vim-top-border`, is a separate package and not loaded).
- aemonge: `/reload` (or a fresh start), then the live check: `` `(` ``, `"`, ```` ``` ````, Backspace, paste with `(`, `ctrl+]` then `"`, all with vim mode on. If `(` also pairs in NORMAL mode, the reload placed autopair outside vim: restart pi for the correct order.

---

### Task 4: Review fixes (worker)

**Files:**

- Modify: `extensions/core.ts`, `extensions/autopair.ts`, `tests/core.test.ts`, `README.md`

- [x] `patch`: after `orig(data)` for `pair` and `fence`, insert only if the opener landed right before the cursor (text before the cursor ends with the opener, or with `` ``` `` for the fence); otherwise return. Protects pi's `ctrl+]` jump-to-char, which consumes the key and parks the cursor on the target.
- [x] `Pairable`: add optional `isShowingAutocomplete?(): boolean`; when it returns true, `patch` passes the key through untouched.
- [x] `patch`: take `deletePair` only when `kb.matches(data, "tui.editor.deleteCharBackward")`; otherwise `orig(data)`.
- [x] `decide`: fence only when nothing follows the cursor on that line; otherwise `none`.
- [x] `autopair.ts`: the runtime guard also requires `typeof handleInput === "function"`.
- [x] Tests: jump simulation (opener not before the cursor → no insert), autocomplete showing → pass-through, backspace with `deleteCharBackward` unbound → single pass-through, fence with text after the cursor → `none`, fence on line 2, complete paste in one chunk then a real `(` pairs, `end` rebound with `up` bound.
- [x] README: keybinding caveat — `left`/`up` rebound: the cursor stays at the end; `right` rebound: inserts the closer instead of stepping over; `delete` rebound: Backspace on a pair removes one character.
- [x] Verify: `node --test tests/core.test.ts` all pass; `node --check extensions/autopair.ts`; `echo | timeout 60 pi -e /home/aemonge/projects/pi-autopair --mode rpc 2>&1 | grep -c 'Failed to load extension'` → `0`.
