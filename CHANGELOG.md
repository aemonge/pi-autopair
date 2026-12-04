# Changelog

## [0.1.0] - 2026-12-04

- Auto-close `()`, `[]`, `{}` and the quotes `"`, `'` and `` ` ``; the cursor lands between the pair.
- A quote typed right after a word character stays a closing quote: `foo"` is left as typed.
- The third `` ` `` opening a line becomes a ```` ``` ```` fence with the closing fence below.
- Typing a closer that is already right ahead steps over it instead of inserting a second one.
- Backspace on an empty pair deletes both characters.
- Paste and keys typed while the autocomplete menu is open pass through untouched; a `ctrl+]` jump-to-character target goes to pi, and one pi consumes gets no closer.
- Composes with `pi-vim-editor`: pairing fires only in INSERT mode.
