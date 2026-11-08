import { afterEach, describe, expect, test } from "bun:test";
import { copyText } from "@avazal/ui/lib/text/copy-text";

const original = globalThis.navigator;

afterEach(() => {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: original,
  });
});

const withClipboard = (writeText: (text: string) => Promise<void>) =>
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { clipboard: { writeText } },
  });

describe("copyText", () => {
  test("writes the text to the clipboard", async () => {
    const written: string[] = [];
    withClipboard((text) => {
      written.push(text);
      return Promise.resolve();
    });
    await copyText("#general");
    expect(written).toEqual(["#general"]);
  });

  test("rejects when the clipboard refuses", async () => {
    withClipboard(() => Promise.reject(new Error("denied")));
    await expect(copyText("x")).rejects.toThrow("denied");
  });
});
