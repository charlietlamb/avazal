import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

let dom: ReturnType<typeof installDom>;
let container: HTMLElement;
let root: Root;
let writes: ReturnType<typeof Promise.withResolvers<void>>[];

beforeEach(() => {
  dom = installDom();
  container = document.createElement("div");
  root = createRoot(container);
  writes = [];
  Object.defineProperty(navigator.clipboard, "writeText", {
    value: () => {
      const write = Promise.withResolvers<void>();
      writes.push(write);
      return write.promise;
    },
  });
});

afterEach(async () => {
  await act(() => root.unmount());
  await dom.restore();
});

const render = (value: string) =>
  act(() => root.render(<CopyButton value={value} />));

const button = () => container.querySelector("button");

const click = () => act(async () => button()?.click());

test.each(["succeeds", "fails"] as const)(
  "the latest copy stays confirmed when an older clipboard write %s",
  async (outcome) => {
    await render("old");
    await click();
    await render("new");
    await click();

    await act(async () => writes[1]?.resolve());
    expect(button()?.getAttribute("aria-label")).toBe("Copied");

    await act(async () => {
      if (outcome === "succeeds") {
        writes[0]?.resolve();
      } else {
        writes[0]?.reject(new Error("Clipboard unavailable"));
      }
    });
    expect(button()?.getAttribute("aria-label")).toBe("Copied");
  }
);

test("a clipboard write that finishes after unmount cannot start a reset timer", async () => {
  await render("value");
  await click();
  await act(() => root.unmount());

  const setTimeout = spyOn(window, "setTimeout");
  try {
    await act(async () => writes[0]?.resolve());
    expect(setTimeout).not.toHaveBeenCalled();
  } finally {
    setTimeout.mockRestore();
  }
});
