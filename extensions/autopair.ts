import {
  CustomEditor,
  type ExtensionAPI,
  type ExtensionUIContext,
} from "@earendil-works/pi-coding-agent";
import { patch, type Pairable } from "./core.js";

type Factory = NonNullable<ReturnType<ExtensionUIContext["getEditorComponent"]>>;

const OURS = Symbol.for("pi-autopair.factory");

/**
 * Auto-close brackets, quotes and ``` fences in Pi's prompt editor.
 * Decorates the editor produced by the active factory instead of replacing it,
 * so it must load before any other custom editor (pi-vim-editor).
 */
export default function (pi: ExtensionAPI): void {
  pi.on("session_start", (_event, ctx) => {
    if (ctx.mode !== "tui") return;
    const previous = ctx.ui.getEditorComponent();
    if (previous && OURS in previous) return;
    const factory: Factory = (tui, theme, keybindings) => {
      const editor =
        previous?.(tui, theme, keybindings) ??
        new CustomEditor(tui, theme, keybindings, { embedWorkingStatus: true });
      const pairable = editor as ReturnType<Factory> & Partial<Pairable>;
      // shortcut: patch moves the cursor with synthesized keys guarded by keybindings.matches (pi-tui has no public setCursor); drop when one lands.
      if (
        typeof pairable.getText === "function" &&
        typeof pairable.getCursor === "function" &&
        typeof pairable.insertTextAtCursor === "function" &&
        typeof pairable.handleInput === "function"
      ) {
        patch(pairable, keybindings);
      } else {
        ctx.ui.notify("pi-autopair doesn't support this editor; auto-closing is off.", "warning");
      }
      return editor;
    };
    ctx.ui.setEditorComponent(Object.assign(factory, { [OURS]: true }));
  });
}
