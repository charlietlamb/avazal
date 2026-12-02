import { expect, mock, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Markdown } from "@/components/agents/thread/markdown";

for (const {
  initial,
  updated,
  value,
  originalLabel,
  copiedLabel,
  nextLabel,
} of [
  {
    initial: "`src/old.ts`",
    updated: "`src/new.ts`",
    value: "src/old.ts",
    originalLabel: "Copy src/old.ts",
    copiedLabel: "Copied src/old.ts",
    nextLabel: "Copy src/new.ts",
  },
  {
    initial: "```ts\nconst first = 1;\n```",
    updated: "```ts\nconst second = 2;\n```",
    value: "const first = 1;",
    originalLabel: "Copy code",
    copiedLabel: "Copied",
    nextLabel: "Copy code",
  },
]) {
  test(`updated Markdown clears feedback for ${originalLabel}`, async () => {
    const { restore, window } = installDom();
    const writeText = mock(() => Promise.resolve());
    Object.defineProperty(window.navigator, "clipboard", {
      value: { writeText },
    });
    const host = window.document.createElement("div");
    window.document.body.append(host);
    const root = createRoot(host as unknown as HTMLElement);
    const render = (value: string) =>
      act(() => root.render(<Markdown text={value} />));

    try {
      await render(initial);
      const button = host.querySelector("button");
      if (button === null) {
        throw new Error("Expected a copy button");
      }
      expect(button.getAttribute("aria-label")).toBe(originalLabel);
      await act(async () => {
        button.focus();
        button.click();
        await Promise.resolve();
      });
      expect(writeText).toHaveBeenCalledWith(value);
      expect(button.getAttribute("aria-label")).toBe(copiedLabel);

      await render(updated);
      expect(host.querySelector("button")?.getAttribute("aria-label")).toBe(
        nextLabel
      );
      expect(window.document.activeElement === button).toBe(true);
    } finally {
      await act(() => root.unmount());
      await restore();
    }
  });
}
