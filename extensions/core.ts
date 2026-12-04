/** What `decide` wants done with a key. */
export type Action =
  | { type: "pair"; close: string }
  | { type: "fence" }
  | { type: "skip" }
  | { type: "deletePair" }
  | { type: "none" };

/** The slice of pi-tui's `Editor` that `patch` needs. */
export type Pairable = {
  getText(): string;
  getCursor(): { line: number; col: number };
  insertTextAtCursor(text: string): void;
  handleInput(data: string): void;
  /** True while pi's autocomplete menu is open; then every key goes through untouched. */
  isShowingAutocomplete?(): boolean;
};

export type Keybindings = { matches(data: string, id: string): boolean };

// Openers → closers; quotes are the three whose closer equals the opener.
const OPEN: Record<string, string> = {
  "(": ")",
  "[": "]",
  "{": "}",
  '"': '"',
  "'": "'",
  "`": "`",
};
const CLOSERS: ReadonlySet<string> = new Set(Object.values(OPEN));

const RIGHT = "\x1b[C";
const LEFT = "\x1b[D";
const UP = "\x1b[A";
const END = "\x1b[F";
const DELETE = "\x1b[3~";
const PASTE_START = "\x1b[200~";
const PASTE_END = "\x1b[201~";

/** Pure pairing rules for one key: backspace → single key → fence → skip-over → quote after word → pair. */
export function decide(
  text: string,
  cursor: { line: number; col: number },
  data: string,
): Action {
  const line = text.split("\n")[cursor.line] ?? "";
  const before = line.slice(0, cursor.col);
  const ahead = line[cursor.col];

  if (data === "\x7f" || data === "\x08") {
    const opener = before.at(-1);
    const close = opener === undefined ? undefined : OPEN[opener];
    return close !== undefined && close === ahead ? { type: "deletePair" } : { type: "none" };
  }
  if (data.length !== 1) return { type: "none" };
  if (data === "`" && /^\s*``$/.test(before)) {
    if (ahead === undefined) return { type: "fence" };
    // Checked before the skip-over rule, so a backtick ahead must still step over it.
    return ahead === "`" ? { type: "skip" } : { type: "none" };
  }
  if (CLOSERS.has(data) && ahead === data) return { type: "skip" };
  if (OPEN[data] === data && /\w$/.test(before)) return { type: "none" };
  const close = OPEN[data];
  return close === undefined ? { type: "none" } : { type: "pair", close };
}

/**
 * Decorates `editor` in place: replaces `handleInput` and performs `decide`'s action with the
 * public editor API plus synthesized cursor keys, every one guarded by the user's keybindings.
 */
export function patch(editor: Pairable, kb: Keybindings): void {
  const orig = editor.handleInput.bind(editor);
  let pasting = false;
  // Runs a cursor/delete key only while the user still has it bound; mirrors pi-vim-editor's passthrough.
  const step = (seq: string, id: string): boolean => {
    if (!kb.matches(seq, id)) return false;
    orig(seq);
    return true;
  };
  // Read after orig(opener): pi's ctrl+] jump-to-char consumes that key and parks the cursor ON the
  // target, or leaves it in place without a match, so the closer waits for the opener to have grown
  // the text by one and to end up right before the cursor.
  const beforeCursor = () => {
    const { line, col } = editor.getCursor();
    return (editor.getText().split("\n")[line] ?? "").slice(0, col);
  };
  editor.handleInput = (data) => {
    // Chunks of a bracketed paste reach handleInput one by one (pi-tui buffers them privately),
    // so a lone "(" mid-paste must pass through untouched.
    if (pasting || data.includes(PASTE_START)) {
      pasting =
        data.lastIndexOf(PASTE_START) > data.lastIndexOf(PASTE_END) ||
        (pasting && !data.includes(PASTE_END));
      return orig(data);
    }
    // An open autocomplete menu owns the key; insertTextAtCursor would close it too.
    if (editor.isShowingAutocomplete?.()) return orig(data);
    const text = editor.getText();
    const action = decide(text, editor.getCursor(), data);
    switch (action.type) {
      case "none":
        return orig(data);
      case "skip":
        if (!step(RIGHT, "tui.editor.cursorRight")) orig(data);
        return;
      case "deletePair":
        // Unbound, Backspace is no deletion in pi (it inserts the byte), so the pair must stay.
        if (!kb.matches(data, "tui.editor.deleteCharBackward")) return orig(data);
        step(DELETE, "tui.editor.deleteCharForward");
        return orig(data);
      case "pair":
        orig(data);
        if (editor.getText().length !== text.length + 1 || !beforeCursor().endsWith(data)) return;
        editor.insertTextAtCursor(action.close);
        step(LEFT, "tui.editor.cursorLeft");
        return;
      case "fence":
        orig(data);
        if (editor.getText().length !== text.length + 1 || !beforeCursor().endsWith("```")) return;
        editor.insertTextAtCursor("\n```");
        if (step(UP, "tui.editor.cursorUp")) step(END, "tui.editor.cursorLineEnd");
        return;
    }
  };
}
