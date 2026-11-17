import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { expandListIndents } from "@/chat/composer/editor/editor-list-indent";
import { readRichText } from "@/chat/composer/rich-text/rich-text-read";

describe("expandListIndents", () => {
  test.each([
    '<ul data-indent="1"><li>one</li><li>two</li></ul>',
    '<ol data-indent="2" start="3"><li><b>three</b></li></ol>',
    '<ul><li>one<ul data-indent="2"><li>two</li></ul></li></ul>',
    '<ul><li>one</li></ul><ul data-indent="1"><li>two</li></ul><ul><li>three</li></ul>',
  ])("expands stored list levels without changing content: %s", (html) => {
    const document = new Window().document as unknown as Document;
    const root = document.createElement("div");
    root.innerHTML = html;
    document.body.append(root);
    const before = readRichText(root);
    const node = root.querySelector("li")?.firstChild;
    const selection = document.getSelection();
    if (node === null || node === undefined || selection === null) {
      throw new Error("no list selection");
    }
    selection.setBaseAndExtent(node, 0, node, 1);
    expandListIndents(root, selection);
    expect(root.querySelector("[data-indent]")).toBeNull();
    expect(readRichText(root)).toEqual(before);
    expect(selection.anchorNode).toBe(node);
    expect(selection.anchorOffset).toBe(0);
    expect(selection.focusNode).toBe(node);
    expect(selection.focusOffset).toBe(1);
    const once = root.innerHTML;
    expandListIndents(root, selection);
    expect(root.innerHTML).toBe(once);
  });
});
