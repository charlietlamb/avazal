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

  test("does nothing without a primary input", () => {
    expect(togglePrimaryInput(page("<p>Hi</p>"))).toBe(false);
  });
});
