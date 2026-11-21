import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { togglePrimaryInput } from "@/lib/input/primary-input";

const page = (body: string) => {
  const { window } = new JSDOM(`<body>${body}</body>`, {
    pretendToBeVisual: true,
  });
  for (const element of window.document.querySelectorAll<HTMLElement>("*")) {
    element.getClientRects = () =>
      (element.hidden ? [] : [{}]) as unknown as DOMRectList;
  }
  return window.document;
};

describe("togglePrimaryInput", () => {
  test("focuses the last visible primary input", () => {
    const document = page(
      '<textarea data-primary-input id="a"></textarea><textarea data-primary-input id="b"></textarea><textarea data-primary-input hidden id="c"></textarea>'
    );
    expect(togglePrimaryInput(document)).toBe(true);
    expect(document.activeElement?.id).toBe("b");
  });

  test("blurs the primary input when it already has focus", () => {
    const document = page('<textarea data-primary-input id="a">Hi</textarea>');
    document.querySelector<HTMLElement>("#a")?.focus();
    expect(togglePrimaryInput(document)).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  test("leaves selected text in a textarea to blur too", () => {
    const document = page(
      '<textarea data-primary-input id="a">Hello</textarea>'
    );
    const input = document.querySelector<HTMLTextAreaElement>("#a");
    input?.focus();
    input?.setSelectionRange(0, 5);
    expect(togglePrimaryInput(document)).toBe(true);
  });

  test("prefers the focused pane, falling back to the page", () => {
    const document = page(
      '<section id="left"><textarea data-primary-input id="a"></textarea></section><section id="right"><textarea data-primary-input id="b"></textarea></section><section id="empty"></section>'
    );
    const left = document.querySelector("#left") ?? document;
    expect(togglePrimaryInput(document, left)).toBe(true);
    expect(document.activeElement?.id).toBe("a");
    document.querySelector<HTMLElement>("#a")?.blur();
    const empty = document.querySelector("#empty") ?? document;
    expect(togglePrimaryInput(document, empty)).toBe(true);
    expect(document.activeElement?.id).toBe("b");
  });

  test("leaves the shortcut to another rich editor that has focus", () => {
    const document = page(
      '<textarea data-primary-input id="a"></textarea><div id="note" tabindex="0"></div>'
    );
    const note = document.querySelector<HTMLElement>("#note");
    Object.defineProperty(note, "contentEditable", { value: "true" });
    note?.focus();
    expect(togglePrimaryInput(document)).toBe(false);
    expect(document.activeElement?.id).toBe("note");
  });

  test("does nothing without a primary input", () => {
    expect(togglePrimaryInput(page("<p>Hi</p>"))).toBe(false);
  });
});
