import { describe, expect, test } from "bun:test";
import type { PromptRefTarget } from "@avazal/schema/ambient/triggers/prompt";
import { Window } from "happy-dom";
import { insertToken } from "@/chat/composer/editor/editor-dom";
import { readPrompt, refElement, writePrompt } from "@/prompt/prompt-dom";

const SHIPPED: PromptRefTarget = {
  kind: "channel",
  id: "chcv_shipped",
  label: "shipped",
};

const MAYA: PromptRefTarget = {
  kind: "person",
  id: "member:U_MAYA",
  label: "Maya Chen",
};

const DMS: PromptRefTarget = { kind: "channel", id: "@dms", label: "DMs" };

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
  return { document, root, selection };
};

const textNode = (root: Element): Text => {
  const node = root.firstChild;
  if (node === null || node.nodeType !== 3) {
    throw new Error("no text");
  }
  return node as Text;
};

describe("prompt tokens", () => {
  test("picking a suggestion swaps the typed trigger for a token", () => {
    const { document, root, selection } = setup(
      "whenever any new message comes in #sh"
    );
    const node = textNode(root);
    insertToken(
      selection,
      { node, start: 34, end: 37 },
      refElement(document, SHIPPED)
    );
    expect(readPrompt(root)).toEqual({
      text: "whenever any new message comes in #shipped",
      refs: [{ ...SHIPPED, start: 34, end: 42 }],
    });
  });

  test("a person token reads as @name and keeps its id", () => {
    const { document, root, selection } = setup("from @ma about pricing");
    insertToken(
      selection,
      { node: textNode(root), start: 5, end: 8 },
      refElement(document, MAYA)
    );
    expect(readPrompt(root)).toEqual({
      text: "from @Maya Chen about pricing",
      refs: [{ ...MAYA, start: 5, end: 15 }],
    });
  });

  test("a place token reads as its label with no sigil", () => {
    const { document, root } = setup("");
    root.append(
      document.createTextNode("anything in "),
      refElement(document, DMS)
    );
    expect(readPrompt(root)).toEqual({
      text: "anything in DMs",
      refs: [{ ...DMS, start: 12, end: 15 }],
    });
  });

  test("removing a token drops its reference and its words", () => {
    const { document, root } = setup("");
    root.append(
      writePrompt(document, {
        text: "Message me what's new in #shipped",
        refs: [{ ...SHIPPED, start: 25, end: 33 }],
      })
    );
    root.querySelector("[data-kind]")?.remove();
    expect(readPrompt(root)).toEqual({
      text: "Message me what's new in",
      refs: [],
    });
  });

  test("written values read back exactly, with several tokens", () => {
    const value = {
      text: "When @Maya Chen posts in #shipped, message me",
      refs: [
        { ...MAYA, start: 5, end: 15 },
        { ...SHIPPED, start: 25, end: 33 },
      ],
    };
    const { document, root } = setup("");
    root.append(writePrompt(document, value));
    expect(readPrompt(root)).toEqual(value);
  });

  test("leading space is trimmed and reference offsets follow", () => {
    const { document, root } = setup("");
    root.append(
      document.createTextNode("   in "),
      refElement(document, SHIPPED)
    );
    expect(readPrompt(root)).toEqual({
      text: "in #shipped",
      refs: [{ ...SHIPPED, start: 3, end: 11 }],
    });
  });

  test("pasted markup reads as plain lines, and a typed #name stays text", () => {
    const { root } = setup(
      "<div>post to <b>#shipped</b></div><div>then <i>message</i> me</div>"
    );
    expect(readPrompt(root)).toEqual({
      text: "post to #shipped\nthen message me",
      refs: [],
    });
  });

  test("a span that only looks like a token isn't trusted", () => {
    const { root } = setup(
      'see <span data-kind="channel" data-value="chcv_x" data-label="x">#x</span>'
    );
    expect(readPrompt(root)).toEqual({ text: "see #x", refs: [] });
  });

  test("a token with a broken id keeps its words as plain text", () => {
    const { document, root } = setup("in ");
    const token = refElement(document, SHIPPED);
    token.setAttribute("data-value", "");
    root.append(token);
    expect(readPrompt(root)).toEqual({ text: "in #shipped", refs: [] });
  });
});
