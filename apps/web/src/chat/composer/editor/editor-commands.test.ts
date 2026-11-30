import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import {
  dropInsertedStyles,
  type FormatCommand,
  formatShortcut,
  runFormat,
} from "@/chat/composer/editor/editor-commands";
import { formatsAt } from "@/chat/composer/editor/editor-dom";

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
    [key("KeyI", { metaKey: true }), true, "italic"],
    [key("KeyI", { ctrlKey: true }), false, "italic"],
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
    expect(formatShortcut(key("KeyI", { ctrlKey: true }), true)).toBeNull();
    expect(formatShortcut(key("KeyI"), false)).toBeNull();
  });

  test("leaves ⌘B to the sidebar", () => {
    expect(formatShortcut(key("KeyB", { metaKey: true }), true)).toBeNull();
  });
});

describe("inline code and code languages", () => {
  test.each([
    ["indent", "<ul><li>one</li><ul><li>two</li></ul></ul>"],
    ["outdent", "<ul><li>one</li></ul><div>two</div>"],
  ] as const)("list %s moves the item without native commands", (command, html) => {
    const { document, root } = editor("<ul><li>one</li><li>two</li></ul>");
    const two = root.querySelectorAll("li")[1]?.firstChild ?? null;
    if (two === null) {
      throw new Error("no item");
    }
    select(document, two, 0, 0);
    document.execCommand = () => {
      throw new Error("native list commands are unreliable");
    };
    runFormat(root, command, formatsAt(root, two));
    expect(root.innerHTML).toBe(html);
  });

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

  test.each([
    ["<pre>​</pre>", "<div><br></div>"],
    [
      "<pre>a = 1\n\nb = 2\n</pre>",
      "<div>a = 1</div><div><br></div><div>b = 2</div>",
    ],
  ])("leaving code block %p puts each line back and the caret at the start", (html, expected) => {
    const { document, root } = editor(html);
    const text = root.querySelector("pre")?.firstChild ?? null;
    if (text === null) {
      throw new Error("no code block");
    }
    select(document, text, 0, 0);
    runFormat(root, "codeBlock", formatsAt(root, text));
    expect(root.innerHTML).toBe(expected);
    expect(document.getSelection()?.anchorNode).toBe(root.firstChild);
  });
});

describe("inserted HTML", () => {
  test("drops the computed styles Chrome adds when pasting", () => {
    const { root } = editor(
      '<div><a href="https://a.co" style="font-size: 13px">a.co</a><span style="font-size: 13px">x</span></div><span data-token="m" style="color: red">@Maya</span>'
    );
    dropInsertedStyles(root);
    expect(root.innerHTML).toBe(
      '<div><a href="https://a.co">a.co</a>x</div><span data-token="m">@Maya</span>'
    );
  });
});
