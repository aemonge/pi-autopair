Status: implemented 2026-12-04

# pi-autopair — design

## Intent

Auto-close `() [] {}`, quotes (`"`, `'`, `` ` ``) and ```` ``` ```` fences in Pi's prompt editor the way nvim-autopairs does in Neovim, so code-shaped prompts stop losing their delimiters. Trivial and speedy: one small package, no configuration, no build step.

## Goals

- Typing an opener inserts opener + closer and leaves the cursor between them.
- Quotes do not pair after a word character: `foo"` stays a closing quote.
- The third backtick that opens a line produces `` ``` `` + newline + `` ``` ``, cursor after the opener.
- Typing a closer that is already right ahead steps over it instead of inserting.
- Backspace on an empty pair deletes both.
- Composes with `pi-vim-editor`: pairing fires only in INSERT mode; NORMAL-mode `(` stays a motion.
- Never acts on paste, escape sequences, or anything that is not a single key.

## Non-goals

Selection wrapping (surround), newline expansion inside `{}`, language tags on fences, undo collapsing, a settings toggle, REPLACE-mode pairing.

## Anti-goals

Touching pi-tui private state; replacing a previously configured custom editor instead of decorating it; needing a build step or a new dependency.

## Constraints

- pi 1.6.0 extension API: `ctx.ui.setEditorComponent()` / `ctx.ui.getEditorComponent()`. `Editor` exposes `getText`, `getCursor`, `insertTextAtCursor` but no public `setCursor`.
- `pi-vim-editor` decorates the active factory's editor in place and passes INSERT-mode keys to the base editor's original `handleInput`, so this package must load **before** `npm:pi-vim-editor`.
- Extensions load through jiti; host packages (`@earendil-works/pi-coding-agent`, `@earendil-works/pi-tui`) are peer-provided, never bundled.
- No new dependencies.

## Approaches

- **A (picked) — public API + synthesized keys.** Decorate the editor in place: intercept `handleInput`, let pi insert the opener through the original handler, `insertTextAtCursor(closer)`, then send pi the terminal sequence for `left` (fence: `up`, then `end`) through the original handler. Every cursor step is guarded with `keybindings.matches(seq, id)`: if the user rebound that key, the text is still correct and the cursor simply stays at the end.
- **B — private state.** Set `state.cursorCol` / `cursorLine` directly, like `pi-vim-editor`'s `port.ts`. Precise and keybinding-independent, but couples to pi-tui internals and needs a compatibility check. Rejected: short, not clean.
- **C — upstream.** Add a public `setCursor` to pi-tui. Right long-term fix, not on this timeline. Worth an issue, not the v1.

## Decisions

- Three layers: `decide(text, cursor, data)` (pure rules), `patch(editor, keybindings)` (sequencing, no pi imports), `autopair.ts` (pi glue). Tests cover the first two with a recording fake; the live TUI is validated by hand.
- Rule order: backspace → single-key check → fence → skip-over → quote-after-word → pair.
- Paste is tracked in `patch` chunk by chunk via the bracketed-paste markers `\x1b[200~` / `\x1b[201~` (same logic as pi-vim-editor), so a key isolated by a chunk boundary still counts as paste.
- The fence fires only when nothing follows the cursor on that line; otherwise the backtick is a plain insert.
- No pairing while the editor reports an open autocomplete menu (`isShowingAutocomplete()`), and no closer for a key pi consumes as a `ctrl+]` jump target: the closer is inserted only if the opener landed right before the cursor.
- `deletePair` requires the key to still be bound to `tui.editor.deleteCharBackward`.
- Key sequences (pi-tui `keys.js`): right `\x1b[C`, left `\x1b[D`, up `\x1b[A`, end `\x1b[F`, delete `\x1b[3~`. Backspace is `\x7f` or `\x08`.
- Layout: `package.json` (explicit `pi.extensions` manifest so only the glue is discovered), `extensions/autopair.ts`, `extensions/core.ts`, `tests/core.test.ts`, `README.md`. Tests live outside `extensions/`.
- Reload guard: the factory carries `Symbol.for("pi-autopair.factory")`; a previous factory that already carries it is left alone.
- Unsupported previous editor (no `getText` / `insertTextAtCursor`): warn with `ctx.ui.notify` and leave it untouched.
- Non-TUI modes (rpc, print) register nothing.

## Left to the builder

README wording, test names.

## Install and validation

`pi install npm:pi-autopair` (from npm), or `pi install .` from a checkout. Load order: it must load before any other editor package — first in `packages` when `npm:pi-vim-editor` is lazy-loaded via `pi-lazy-packages`. Hands-on: in a live session with vim mode on, type `` `(` ``, `"`, ```` ``` ````, Backspace, and paste a block containing `(`.


## Release

- npm name `pi-autopair` (unscoped). MIT, `Copyright (c) 2026 aemonge`. Repository `https://github.com/aemonge/pi-autopair`.
- `CHANGELOG.md` uses `## [x.y.z] - YYYY-MM-DD` headings so pi shows new versions under "Extension Updates".
- Demos are VHS tapes in `demo/` rendered with `make demo`; `pi.image` points at `demo/autopair.gif` for the gallery.
- Published tarball: `extensions/`, `package.json`, `README.md`, `LICENSE`, `CHANGELOG.md`, `demo/*.gif` — never `tests/` or `docs/`.
