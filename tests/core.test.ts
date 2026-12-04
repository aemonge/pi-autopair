import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { decide, patch, type Action } from "../extensions/core.ts";

const ALL = [
  "tui.editor.cursorRight",
  "tui.editor.cursorLeft",
  "tui.editor.cursorUp",
  "tui.editor.cursorLineEnd",
  "tui.editor.deleteCharForward",
  "tui.editor.deleteCharBackward",
];

describe("decide", () => {
  // [name, text, cursor, data, expected]
  const table: [string, string, { line: number; col: number }, string, Action][] = [
    ["open bracket pairs", "", { line: 0, col: 0 }, "(", { type: "pair", close: ")" }],
    ["open bracket pairs", "a", { line: 0, col: 1 }, "[", { type: "pair", close: "]" }],
    ["open bracket pairs", "", { line: 0, col: 0 }, "{", { type: "pair", close: "}" }],
    ["quote pairs at start", "", { line: 0, col: 0 }, '"', { type: "pair", close: '"' }],
    ["quote after word char is plain", "foo", { line: 0, col: 3 }, '"', { type: "none" }],
    ["quote after word char is plain", "foo", { line: 0, col: 3 }, "'", { type: "none" }],
    ["quote after word char is plain", "foo", { line: 0, col: 3 }, "`", { type: "none" }],
    ["quote after punctuation pairs", "foo ", { line: 0, col: 4 }, '"', { type: "pair", close: '"' }],
    ["quote after punctuation pairs", "(", { line: 0, col: 1 }, "'", { type: "pair", close: "'" }],
    ["typing closer ahead steps over", "()", { line: 0, col: 1 }, ")", { type: "skip" }],
    ["typing closer ahead steps over", "[]", { line: 0, col: 1 }, "]", { type: "skip" }],
    ["typing closer ahead steps over", '""', { line: 0, col: 1 }, '"', { type: "skip" }],
    ["typing closer ahead steps over", "``x", { line: 0, col: 1 }, "`", { type: "skip" }],
    ["typing closer with nothing ahead is plain", "(a", { line: 0, col: 2 }, ")", { type: "none" }],
    ["opener ahead still pairs", "((", { line: 0, col: 1 }, "(", { type: "pair", close: ")" }],
    ["third backtick opening a line is a fence", "``", { line: 0, col: 2 }, "`", { type: "fence" }],
    ["third backtick opening a line is a fence", "  ``", { line: 0, col: 4 }, "`", { type: "fence" }],
    ["third backtick with text after the cursor is plain", "``abc", { line: 0, col: 2 }, "`", { type: "none" }],
    ["third backtick over a backtick steps over", "```", { line: 0, col: 2 }, "`", { type: "skip" }],
    ["fence on a later line", "x\n``", { line: 1, col: 2 }, "`", { type: "fence" }],
    ["third backtick mid-line is a quote", "a``", { line: 0, col: 3 }, "`", { type: "pair", close: "`" }],
    ["multi-line cursor", "(\n)", { line: 1, col: 0 }, ")", { type: "skip" }],
    ["backspace on empty pair deletes both", "()", { line: 0, col: 1 }, "\x7f", { type: "deletePair" }],
    ["backspace on empty pair deletes both", '""', { line: 0, col: 1 }, "\x08", { type: "deletePair" }],
    ["backspace elsewhere is plain", "(a)", { line: 0, col: 2 }, "\x7f", { type: "none" }],
    ["backspace elsewhere is plain", "ab", { line: 0, col: 1 }, "\x7f", { type: "none" }],
    ["backspace elsewhere is plain", "(", { line: 0, col: 1 }, "\x7f", { type: "none" }],
    ["paste and escape sequences are ignored", "", { line: 0, col: 0 }, "\x1b[200~(\x1b[201~", { type: "none" }],
    ["paste and escape sequences are ignored", "", { line: 0, col: 0 }, "\x1b[A", { type: "none" }],
    ["paste and escape sequences are ignored", "", { line: 0, col: 0 }, "ab", { type: "none" }],
  ];
  for (const [name, text, cursor, data, expected] of table) {
    test(name, () => {
      assert.deepEqual(decide(text, cursor, data), expected);
    });
  }
});

describe("patch", () => {
  // `key:"<data>"` with control bytes shown as \xNN (JSON.stringify would hide \x7f entirely).
  const keyCall = (d: string) =>
    'key:"' +
    d.replace(/[\x00-\x1f\x7f"\\]/g, (c) =>
      c === '"' || c === "\\" ? "\\" + c : "\\x" + c.charCodeAt(0).toString(16).padStart(2, "0"),
    ) +
    '"';
  // Steps share one editor: [key or paste chunks fed in order, expected calls after the step].
  type Step = [data: string | string[], calls: string[]];
  // Extra fake behaviour: autocomplete open, or an original handler that consumes the key without
  // inserting (pi's ctrl+] jump-to-char), parking the cursor at `jumpTo` or leaving it in place on `null`.
  type Fake = { autocomplete?: boolean; jumpTo?: { line: number; col: number } | null };
  // [name, text, cursor, allowed keybinding ids, steps, fake]
  const table: [string, string, { line: number; col: number }, string[], Step[], Fake?][] = [
    [
      "pair: opener via original, closer inserted, then left",
      "",
      { line: 0, col: 0 },
      ALL,
      [["(", ['key:"("', "insert:)", 'key:"\\x1b[D"']]],
    ],
    [
      "fence: opener, newline + closing fence, up, end",
      "``",
      { line: 0, col: 2 },
      ALL,
      [["`", ['key:"`"', "insert:\n```", 'key:"\\x1b[A"', 'key:"\\x1b[F"']]],
    ],
    ["skip: right only", "()", { line: 0, col: 1 }, ALL, [[")", ['key:"\\x1b[C"']]]],
    [
      "skip when right rebound inserts the char",
      "()",
      { line: 0, col: 1 },
      [],
      [[")", ['key:")"']]],
    ],
    [
      "deletePair: forward delete then backspace",
      "()",
      { line: 0, col: 1 },
      ALL,
      [["\x7f", ['key:"\\x1b[3~"', 'key:"\\x7f"']]],
    ],
    [
      "deletePair when delete rebound is a plain backspace",
      "()",
      { line: 0, col: 1 },
      ["tui.editor.deleteCharBackward"],
      [["\x7f", ['key:"\\x7f"']]],
    ],
    [
      "backspace with backspace unbound is a single pass-through",
      "()",
      { line: 0, col: 1 },
      ALL.filter((id) => id !== "tui.editor.deleteCharBackward"),
      [["\x7f", ['key:"\\x7f"']]],
    ],
    [
      "pair when left rebound leaves the cursor at the end",
      "",
      { line: 0, col: 0 },
      [],
      [["(", ['key:"("', "insert:)"]]],
    ],
    ["fence when up rebound sends no end", "``", { line: 0, col: 2 }, [], [["`", ['key:"`"', "insert:\n```"]]]],
    [
      "fence when end rebound sends up only",
      "``",
      { line: 0, col: 2 },
      ALL.filter((id) => id !== "tui.editor.cursorLineEnd"),
      [["`", ['key:"`"', "insert:\n```", 'key:"\\x1b[A"']]],
    ],
    [
      "jump target key inserts no closer",
      '"',
      { line: 0, col: 1 },
      ALL,
      [['"', ['key:"\\""']]],
      { jumpTo: { line: 0, col: 0 } },
    ],
    [
      "jump with no match inserts no closer",
      '"',
      { line: 0, col: 1 },
      ALL,
      [['"', ['key:"\\""']]],
      { jumpTo: null },
    ],
    [
      "autocomplete showing passes the key through",
      "",
      { line: 0, col: 0 },
      ALL,
      [["(", ['key:"("']]],
      { autocomplete: true },
    ],
    [
      "unhandled keys pass through",
      "ab",
      { line: 0, col: 2 },
      ALL,
      [["c", ['key:"c"']], ["\x7f", ['key:"\\x7f"']]],
    ],
    [
      "paste chunks pass through untouched",
      "",
      { line: 0, col: 0 },
      ALL,
      [
        [
          ["\x1b[200~", "(", ")\x1b[201~"],
          ['key:"\\x1b[200~"', 'key:"("', 'key:")\\x1b[201~"'],
        ],
        ["(", ['key:"("', "insert:)", 'key:"\\x1b[D"']],
      ],
    ],
    [
      "complete paste in one chunk then a real pair",
      "",
      { line: 0, col: 0 },
      ALL,
      [
        ["\x1b[200~(\x1b[201~", ['key:"\\x1b[200~(\\x1b[201~"']],
        ["(", ['key:"("', "insert:)", 'key:"\\x1b[D"']],
      ],
    ],
  ];
  for (const [name, text, cursor, allowed, steps, fake] of table) {
    test(name, () => {
      const calls: string[] = [];
      // Content the fake reports: reset to the row's text for every step (the patched handleInput is shared).
      let typed = text;
      let at = cursor;
      // Like pi's insertCharacter: a printable key lands right before the cursor, on its line.
      const put = (t: string) => {
        const lines = typed.split("\n");
        lines[at.line] = lines[at.line].slice(0, at.col) + t + lines[at.line].slice(at.col);
        typed = lines.join("\n");
        at = { ...at, col: at.col + t.length };
      };
      const editor = {
        getText: () => typed,
        getCursor: () => at,
        insertTextAtCursor: (t: string) => calls.push("insert:" + t),
        isShowingAutocomplete: () => fake?.autocomplete === true,
        handleInput: (d: string) => {
          calls.push(keyCall(d));
          if (fake?.jumpTo) at = fake.jumpTo;
          else if (fake?.jumpTo !== null && /^[\x20-\x7e]$/.test(d)) put(d);
        },
      };
      patch(editor, { matches: (_seq: string, id: string) => allowed.includes(id) });
      for (const [data, expected] of steps) {
        for (const chunk of [data].flat()) editor.handleInput(chunk);
        assert.deepEqual(calls, expected);
        calls.length = 0;
        typed = text;
        at = cursor;
      }
    });
  }
});
