import { expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SectionBlock } from "@/components/chat/rich/blocks/section-block";
import { withDom } from "@/testing/render-hook";

const pipeTable = (prefix: string) =>
  [
    "| Item |",
    "| --- |",
    ...Array.from({ length: 21 }, (_, index) => `| ${prefix} ${index + 1} |`),
  ].join("\n");

test("keeps the surviving pipe table's own filter when another is removed", () =>
  withDom(async (window) => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const render = (text: string) =>
      act(() =>
        root.render(
          <SectionBlock
            block={{ _tag: "Section", inlines: [{ _tag: "Text", text }] }}
          />
        )
      );
    const first = pipeTable("Alpha");
    const second = pipeTable("Beta");
    try {
      await render(`${first}\n\n${second}`);
      const [firstFilter, secondFilter] = host.querySelectorAll("input");
      if (!(firstFilter && secondFilter)) {
        throw new Error("Expected two filterable tables");
      }

      const filter = (input: HTMLInputElement, value: string) =>
        act(() => {
          Object.assign(input, {
            attachEvent: () => undefined,
            detachEvent: () => undefined,
          });
          const dispatch = (type: string) =>
            input.dispatchEvent(
              new window.Event(type, { bubbles: true }) as unknown as Event
            );
          dispatch("focusin");
          Reflect.set(HTMLInputElement.prototype, "value", value, input);
          dispatch("input");
          dispatch("keyup");
          dispatch("focusout");
        });
      await filter(firstFilter, "Alpha 21");
      await filter(secondFilter, "Beta 21");
      expect(
        Array.from(
          host.querySelectorAll("tbody td"),
          (cell) => cell.textContent
        )
      ).toEqual(["Alpha 21", "Beta 21"]);

      await render(second);

      expect(host.querySelector("input")?.value).toBe("Beta 21");
      expect(host.querySelector("tbody td")?.textContent).toBe("Beta 21");
    } finally {
      await act(() => root.unmount());
    }
  }));
