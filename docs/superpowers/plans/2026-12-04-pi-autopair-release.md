# pi-autopair Release Prep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make `pi-autopair` publishable and releasable: stranger-facing docs, MIT license, changelog, npm metadata, VHS demo tapes with a Makefile, and one commit on `main`.

**Architecture:** No runtime changes. Metadata lives in `package.json` (the explicit `pi.extensions` manifest stays), demos are VHS tapes rendered locally with `make demo` (the agent sandbox has no pty), and the Makefile is the only dev tooling.

**Tech Stack:** npm (published by aemonge), VHS v0.12.1 + ttyd + ffmpeg (installed on the host), git (init/add/commit by the agent; tag, remote and push by aemonge — `devbox-git` policy denies them here).

**Spec:** `docs/superpowers/specs/2026-12-04-pi-autopair-design.md` (Release section)

## Global Constraints

- npm name `pi-autopair` (unscoped; free as of 2026-12-04). License MIT, `Copyright (c) 2026 aemonge`. Repository `https://github.com/aemonge/pi-autopair`.
- No new dependencies, no build step; tests stay outside `extensions/`.
- GIFs `demo/autopair.gif` and `demo/vim.gif`; tapes `demo/autopair.tape` and `demo/vim.tape`; README image links use `https://github.com/aemonge/pi-autopair/raw/main/<file>`.
- Every README claim must match `extensions/core.ts` and `extensions/autopair.ts` (read both first).
- Nothing under `~/.pi/agent`; no git commands from workers.

## Review Focus

1. `npm pack --dry-run` must list `extensions/autopair.ts`, `extensions/core.ts`, `package.json`, `README.md`, `LICENSE`, `CHANGELOG.md` — nothing from `tests/` or `docs/` (Task 1).
2. CHANGELOG heading `## [0.1.0] - 2026-12-04` so pi's "Extension Updates" parses it (Task 1).
3. Tapes never send `Enter` to pi's editor (that submits a prompt); the only `Enter` launches pi; exit is `Ctrl+c` twice (Task 2).
4. On the vim tape `-e .` precedes `-e npm:pi-vim-editor` (load order) (Task 2).
5. Makefile recipes use tabs; `make test` runs the suite (Task 2).

---

### Task 1: Metadata, license, changelog, README

**Files:**

- Modify: `package.json`, `README.md`
- Create: `LICENSE`, `CHANGELOG.md`, `.gitignore`

**Interfaces:**

- Produces: `demo/autopair.gif` and `demo/vim.gif` as the only demo file names referenced anywhere.

- [x] **Step 1: package.json** — add `"author": "aemonge"`, `"repository": {"type": "git", "url": "git+https://github.com/aemonge/pi-autopair.git"}`, `"homepage": "https://github.com/aemonge/pi-autopair#readme"`, `"bugs": {"url": "https://github.com/aemonge/pi-autopair/issues"}`, `"files": ["extensions", "demo/*.gif", "README.md", "LICENSE", "CHANGELOG.md"]`; extend keywords with `autopairs`, `auto-close`, `brackets`, `quotes`, `editor`, `nvim-autopairs`; `"pi": {"extensions": ["./extensions/autopair.ts"], "image": "demo/autopair.gif"}`. Keep name, version, type, license, engines, peerDependencies unchanged.
- [x] **Step 2: LICENSE** — MIT text, `Copyright (c) 2026 aemonge`.
- [x] **Step 3: CHANGELOG.md** — `# Changelog`, then `## [0.1.0] - 2026-12-04` listing: bracket and quote pairs, quotes after a word char stay closing, ``` fence with the closing fence below, skip-over, Backspace on an empty pair, pass-through for paste / open autocomplete / `ctrl+]` jump targets, composes with pi-vim-editor.
- [x] **Step 4: .gitignore** — `node_modules/`, `*.log`, `.DS_Store`.
- [x] **Step 5: README.md** (no length cap) — title, badges (npm version, MIT), one-line pitch, the two GIFs, Features, Install (`pi install npm:pi-autopair`; local development: `pi install .`), How it works (decorates the active editor in place; must load before other editor packages; with pi-vim-editor pairing fires only in INSERT), Caveats (rebound keys as in the current README; `ctrl+]` jump target passes through; autocomplete menu open → key passes through; paste untouched), Not supported (current list), Development (`make test`, `make demo`, `make pack`), License.
- [x] **Step 6: Verify** — `npm pack --dry-run` shows the expected files only; `node --test tests/core.test.ts` → 46 pass.

### Task 2: Demo tapes and Makefile

**Files:**

- Create: `demo/autopair.tape`, `demo/vim.tape`, `Makefile`

- [x] **Step 1: common tape header** (both) — `Output demo/<name>.gif`, `Set Shell "bash"`, `Set FontSize 14`, `Set Width 1000`, `Set Height 620`, `Set Framerate 30`, `Set TypingSpeed 90ms`; a comment line giving the fallback launch (plain `pi -e .` on the normal config) for when the clean agent dir doesn't start.
- [x] **Step 2: autopair.tape** — `Type "PI_CODING_AGENT_DIR=$(mktemp -d) pi -e ."`, `Enter` (launch only), `Sleep 5s`, `Type "call("`, `Sleep 500ms`, `Type "sum("`, `Type "x, y"`, `Sleep 500ms`, `Type ")"` (skip-over), `Sleep 500ms`, `Type ")"`, `Sleep 800ms`, `Ctrl+j`, `Sleep 300ms`, `Type "```"`, `Sleep 1s`, `Type "ts"`, `Sleep 800ms`, `Type "("`, `Sleep 600ms`, `Backspace`, `Sleep 2s`, `Ctrl+c`, `Sleep 300ms`, `Ctrl+c`.
- [x] **Step 3: vim.tape** — launch `PI_CODING_AGENT_DIR=$(mktemp -d) pi -e . -e npm:pi-vim-editor`, `Enter`, `Sleep 9s`, `Type "x("`, `Sleep 600ms`, `Backspace`, `Sleep 400ms`, `Escape`, `Sleep 800ms`, `Type "("`, `Sleep 1s`, `Type "i"`, `Sleep 300ms`, `Type "("`, `Sleep 1500ms`, `Ctrl+c`, `Sleep 300ms`, `Ctrl+c`.
- [x] **Step 4: Makefile** — targets `test` (`node --test tests/core.test.ts`), `demo` (`vhs demo/autopair.tape` then `vhs demo/vim.tape`), `pack` (`npm pack --dry-run`); tab-indented recipes; `.PHONY`.
- [x] **Step 5: Verify** — `make test` passes; `make -n demo` prints both vhs lines; note that tape syntax cannot be executed here (no pty).

### Task 3: Review and commit (main session)

- [x] `reviewer` over every new or changed file.
- [x] `git init -b main`, `git add -A`, inspect `git status --short`, `git commit -m "feat: pi-autopair 0.1.0 — auto-close brackets, quotes and ``` fences in Pi's prompt editor"`.
- aemonge (outside the agent sandbox): `make demo` → commit the GIFs → `git tag -a v0.1.0` → `git remote add origin git@github.com:aemonge/pi-autopair.git && git push -u origin main --tags` → `npm publish` → release from the tag.
