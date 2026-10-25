import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import {
  type FormatCommand,
  formatShortcut,
  isUrl,
  languageLabel,
  runFormat,
  setCodeLanguage,
} from "@/chat/composer/editor-commands";
import { formatsAt } from "@/chat/composer/editor-dom";

const key = (
  code: string,
  modifiers: Partial<{
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
  }> = {}
) => ({
  key: "",
  code,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...modifiers,
});

const editor = (html: string) => {
  const document = new Window().document as unknown as Document;
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  return { document, root };
};

const select = (document: Document, node: Node, start: number, end: number) => {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

describe("formatShortcut", () => {
  test.each<[ReturnType<typeof key>, boolean, FormatCommand]>([
    [key("KeyB", { metaKey: true }), true, "bold"],
    [key("KeyB", { ctrlKey: true }), false, "bold"],
    [key("KeyX", { metaKey: true, shiftKey: true }), true, "strike"],
    [key("KeyC", { metaKey: true, shiftKey: true }), true, "code"],
    [
      key("KeyC", { metaKey: true, shiftKey: true, altKey: true }),
      true,
      "codeBlock",
    ],
    [key("Digit8", { metaKey: true, shiftKey: true }), true, "bullet"],
  ])("%o on mac=%p is %p", (event, mac, expected) => {
    expect(formatShortcut(event, mac)).toBe(expected);
  });

  test("needs the platform's modifier", () => {
    expect(formatShortcut(key("KeyB", { ctrlKey: true }), true)).toBeNull();
    expect(formatShortcut(key("KeyB"), false)).toBeNull();
  });
});

describe("inline code and code languages", () => {
  test("wraps the selection in code, and unwraps it again", () => {
    const { document, root } = editor("run bun x now");
    const text = root.firstChild;
    if (text === null) {
      throw new Error("no text");
    }
    select(document, text, 4, 9);
    runFormat(root, "code", formatsAt(root, text));
    expect(root.innerHTML).toBe("run <code>bun x</code> now");
    const inner = root.querySelector("code")?.firstChild ?? null;
    if (inner === null) {
      throw new Error("no code");
    }
    select(document, inner, 1, 1);
    runFormat(root, "code", formatsAt(root, inner));
    expect(root.textContent).toBe("run bun x now");
    expect(root.querySelector("code")).toBeNull();
  });

  test("the language lives on the code block around the caret", () => {
    const { root } = editor("<pre>x()</pre>");
    const inner = root.querySelector("pre")?.firstChild ?? null;
    if (inner === null) {
      throw new Error("no pre");
    }
    setCodeLanguage(root, inner, "go");
    expect(root.innerHTML).toBe('<pre data-language="go">x()</pre>');
    setCodeLanguage(root, inner, null);
    expect(root.innerHTML).toBe("<pre>x()</pre>");
    expect([
      languageLabel("go"),
      languageLabel(null),
      languageLabel("rust"),
    ]).toEqual(["Go", "Plain text", "rust"]);
  });

  test("only http links count as urls", () => {
    expect([
      isUrl("https://a.co/x"),
      isUrl(" http://a.co "),
      isUrl("a.co"),
      isUrl("javascript:alert(1)"),
    ]).toEqual([true, true, false, false]);
  });
});
