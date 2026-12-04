# pi-autopair

[![npm](https://img.shields.io/npm/v/pi-autopair)](https://www.npmjs.com/package/pi-autopair)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/aemonge/pi-autopair/blob/main/LICENSE)

Auto-close brackets, quotes and ```` ``` ```` fences in Pi's prompt editor, the way [nvim-autopairs](https://github.com/windwp/nvim-autopairs) does in Neovim. No configuration, no build step.

<table>
  <tr>
    <td width="50%"><img src="https://github.com/aemonge/pi-autopair/raw/main/demo/autopair.gif" alt="Typing call(sum(x, y)) in Pi's prompt editor: every ( closes itself, each ) steps over the closer that is already there, three backticks open a code fence with its closing fence below, and Backspace removes an empty pair."></td>
    <td width="50%"><img src="https://github.com/aemonge/pi-autopair/raw/main/demo/vim.gif" alt="With pi-vim-editor loaded after pi-autopair: ( pairs in INSERT mode, Backspace removes the empty pair, ( in NORMAL mode stays a motion, and ( pairs again after i returns to INSERT mode."></td>
  </tr>
  <tr>
    <td align="center">
      <strong>Bracket pairs, skip-over, fences</strong><br>
      <small>Type <code>call(sum(x, y))</code>, open a <code>```</code> fence, and Backspace an empty pair.</small>
    </td>
    <td align="center">
      <strong>Together with pi-vim-editor</strong><br>
      <small>Pairs in INSERT mode; a NORMAL-mode <code>(</code> stays a motion.</small>
    </td>
  </tr>
</table>

## Features

- Typing `(`, `[` or `{` inserts the pair and leaves the cursor between them.
- Quotes (`"`, `'`, `` ` ``) pair too, but not after an ASCII word character (`[A-Za-z0-9_]`): `foo"` stays a closing quote. After a space, punctuation or another opener they pair.
- The third backtick opening a line (nothing before it but whitespace, nothing after the cursor) produces a ```` ``` ```` fence with a closing fence below; the cursor stays on the opener line.
- Typing a closer that is already right ahead steps over it instead of inserting a second one.
- Backspace on an empty pair deletes both characters.
- Composes with `pi-vim-editor`: pairing fires only in INSERT mode; a NORMAL-mode `(` stays a motion.
- Never acts on paste, escape sequences or anything that is not a single key, and it leaves the key alone while the autocomplete menu is open or pi consumes it as a `ctrl+]` jump-to-character target.

## Install

```sh
pi install npm:pi-autopair
```

From a checkout: `pi install .`

Load order matters: pi-autopair must load **before** any other package that replaces or decorates the editor, `npm:pi-vim-editor` included. See [How it works](#how-it-works).

## How it works

pi-autopair decorates the active editor in place instead of replacing it. On session start it takes the editor component pi would use (pi's own `CustomEditor` when none is registered), and when pi builds the editor it wraps that editor's `handleInput` with a small set of rules. The opener goes through the editor's own handler, the closer is inserted with the public `insertTextAtCursor`, and the cursor is moved with the editor's own cursor and delete keys, each sent only while the user still has it bound to its default action (see [Caveats](#caveats)). No private state is touched, there is nothing to configure, only the TUI mode is affected, and an editor that lacks the public methods pi-autopair needs is left untouched, with a warning.

Load order matters because pi-autopair wraps whatever editor came before it. Keep it ahead of every other editor package in the `packages` list of `~/.pi/agent/settings.json`; first is simplest. Loaded first, pi-vim-editor wraps pi-autopair's editor and forwards it only INSERT-mode keys, so pairing fires in INSERT mode while a NORMAL-mode `(` stays a motion. Loaded after it, every key would reach the pairing rules first, NORMAL mode included.

## Caveats

Every cursor move is the editor's own key, sent only while the user still has it bound to its default action, so a rebound key never loses or half-deletes text. With one of these keys rebound or unbound:

- `left` or `up`: the cursor stays at the end of what was inserted.
- `end`: the cursor moves up to the opener line but stops three columns in, inside an indented opener.
- `right`: a closer typed ahead is inserted instead of stepped over — so three backticks give four backticks and no fence.
- `delete`: Backspace on an empty pair removes one character.
- Backspace itself: the key is left to pi.

Three pass-throughs:

- While the autocomplete menu is open, every key goes through untouched.
- Paste is left untouched: it is tracked through the terminal's bracketed-paste markers chunk by chunk, so a lone `(` split off mid-paste still passes through.
- After `ctrl+]`, the next key is pi's jump-to-character target: it goes to pi, and when pi consumes it instead of inserting it, no closer is added.

## Not supported

Selection wrapping (surround), newline expansion inside `{}`, language tags on fences, undo collapsing, a settings toggle, REPLACE-mode pairing.

## Development

- `make test` runs the test suite on Node 22.18 or newer (the TypeScript sources run directly, no build step).
- `make demo` renders `demo/autopair.gif` and `demo/vim.gif` from the VHS tapes in `demo/`.
- `make pack` lists the files `npm publish` would ship.

## License

[MIT](LICENSE) © aemonge
