import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { shiftListItems } from "@/chat/composer/editor/editor-list-indent";
import { readRichText } from "@/chat/composer/rich-text/rich-text-read";

const editor = (html: string) => {
  const window = new Window();
  const root = window.document.createElement("div");
  root.innerHTML = html;
  window.document.body.append(root);
  return { root: root as unknown as Element, window };
};

const shift = (
  html: string,
  select: string,
  direction: "indent" | "outdent",
  times = 1
) => {
  const { root, window } = editor(html);
  const selection = window.document.getSelection() as unknown as Selection;
  const items = [...root.querySelectorAll(select)];
  const first = items[0]?.firstChild ?? null;
  const last = items.at(-1)?.firstChild ?? null;
  if (first !== null && last !== null) {
    selection.setBaseAndExtent(first, 0, last, 0);
  }
  for (let step = 0; step < times; step += 1) {
    shiftListItems(root, selection, direction);
  }
  return { html: root.innerHTML, root, selection };
};

describe("shiftListItems", () => {
  test("Tab nests an item under the one above and joins its sub-list", () => {
    expect(
      shift(
        "<ul><li>a</li><ul><li>b</li></ul><li>c</li></ul>",
        ":scope > ul > li:last-child",
        "indent"
      ).html
    ).toBe("<ul><li>a</li><ul><li>b</li><li>c</li></ul></ul>");
  });

  test("Tab stops at Slack's deepest indent, 8", () => {
    const { root } = shift("<ul><li>a</li></ul>", "li", "indent", 12);
    expect(readRichText(root)).toEqual({
      blocks: [
        {
          _tag: "List",
          style: "bullet",
          indent: 8,
          items: [[{ _tag: "Text", text: "a" }]],
        },
      ],
    });
  });

  test("Shift+Tab lifts an item and keeps the items after it nested", () => {
    expect(
      shift(
        "<ol><li>a</li><ol><li>b</li><li>c</li></ol></ol>",
        "ol ol li:first-child",
        "outdent"
      ).html
    ).toBe("<ol><li>a</li><li>b</li><ol><li>c</li></ol></ol>");
  });

  test("Shift+Tab keeps a numbered item numbered under a bullet, as Slack does", () => {
    expect(
      shift(
        "<ul><li>a</li><ol><li>b</li><li>c</li></ol><li>d</li></ul>",
        "ol li:first-child",
        "outdent"
      ).html
    ).toBe(
      "<ul><li>a</li></ul><ol><li>b</li><ol><li>c</li></ol></ol><ul><li>d</li></ul>"
    );
  });

  test("outdenting a top-level item turns it into a line and keeps the caret", () => {
    const { html, selection } = shift(
      "<ul><li>a</li><li>b</li><li>c</li></ul>",
      "li:nth-child(2)",
      "outdent"
    );
    expect(html).toBe("<ul><li>a</li></ul><div>b</div><ul><li>c</li></ul>");
    expect(selection.anchorNode?.textContent).toBe("b");
  });

  test("a selection of items shifts together", () => {
    expect(
      shift(
        "<ul><li>a</li><li>b</li><li>c</li></ul>",
        "li:not(:first-child)",
        "indent"
      ).html
    ).toBe("<ul><li>a</li><ul><li>b</li><li>c</li></ul></ul>");
  });
});
