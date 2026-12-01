import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Window } from "happy-dom";
import {
  type TokenLabels,
  tokenElement,
} from "@/chat/composer/editor/composer-tokens";
import { placeCaretAtEnd } from "@/chat/composer/editor/editor-caret";
import {
  applyInlineShortcut,
  caretIn,
  formatsAt,
  insertToken,
  startsLine,
  textBefore,
} from "@/chat/composer/editor/editor-dom";
import { readRichText } from "@/chat/composer/rich-text/rich-text-read";

const LABELS: TokenLabels = {
  member: () => "Maya Chen",
  channel: () => "design",
  emoji: () => ({ text: "👀", url: null }),
  group: () => "design-team",
  mine: () => false,
};

const setup = (html: string) => {
  const window = new Window();
  const document = window.document as unknown as Document;
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  const selection = document.getSelection();
  if (selection === null) {
    throw new Error("no selection");
  }
  const place = (node: Node, offset: number) => {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  };
  return { document, place, root, selection };
};

const firstText = (root: Element): Text => {
  const node = root.firstChild;
  if (node === null || node.nodeType !== 3) {
    throw new Error("no text");
  }
  return node as Text;
};

describe("editor DOM", () => {
  test("the caret reports the text before it", () => {
    const { place, root, selection } = setup("hey @ma there");
    place(firstText(root), 7);
    const caret = caretIn(root, selection);
    expect(caret && textBefore(caret)).toBe("hey @ma");
  });

  test("choosing a mention swaps the query for a chip and a space", () => {
    const { document, place, root, selection } = setup("hey @ma there");
    const node = firstText(root);
    place(node, 7);
    insertToken(
      selection,
      { node, start: 4, end: 7 },
      tokenElement(
        document,
        { _tag: "MemberMention", memberId: ExternalId.make("U1") },
        LABELS
      )
    );
    expect(readRichText(root)).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "hey " },
            { _tag: "MemberMention", memberId: ExternalId.make("U1") },
            { _tag: "Text", text: " there" },
          ],
        },
      ],
    });
    expect(selection.anchorNode?.textContent).toBe(" ");
  });

  test("closing a markdown span wraps it and keeps typing outside", () => {
    const { place, root, selection } = setup("say *hi*");
    const node = firstText(root);
    place(node, 8);
    const caret = caretIn(root, selection);
    if (caret === null) {
      throw new Error("no caret");
    }
    applyInlineShortcut(selection, caret, {
      inner: "hi",
      start: 4,
      end: 8,
      style: "bold",
    });
    expect(root.innerHTML).toBe("say <b>hi</b>​");
    expect(formatsAt(root, selection.anchorNode).active.has("bold")).toBe(
      false
    );
  });

  test("formats are read from the caret's ancestors", () => {
    const { root } = setup(
      '<ul><li><b><i>deep</i></b></li></ul><pre data-language="go">x</pre>'
    );
    const deep = root.querySelector("i")?.firstChild ?? null;
    expect([...formatsAt(root, deep).active].toSorted()).toEqual([
      "bold",
      "bullet",
      "italic",
    ]);
    expect(
      formatsAt(root, root.querySelector("pre")?.firstChild ?? null)
    ).toEqual({ active: new Set(["codeBlock"]), language: "go" });
  });
});

describe("line starts", () => {
  test("a caret inside formatting at the start of a line starts it", () => {
    const { root } = setup(
      "<div>one</div><div><s><i>- </i></s></div><div><s>x<i>- </i></s></div>"
    );
    const starts = [...root.querySelectorAll("i")].map((element) =>
      element.firstChild === null ? null : startsLine(root, element.firstChild)
    );
    expect(starts).toEqual([true, false]);
  });

  test("the caret placed at the end resumes outside trailing formatting", () => {
    const { root, selection } = setup("<div>one <s>two</s></div>");
    placeCaretAtEnd(root as HTMLElement);
    const caret = caretIn(root, selection);
    expect(caret?.node.parentElement?.tagName).toBe("DIV");
    expect(readRichText(root)).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "one " },
            { _tag: "Text", text: "two", style: { strike: true } },
          ],
        },
      ],
    });
  });
});
