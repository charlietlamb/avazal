import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { copyWithNotice } from "./chat-toasts";

const original = globalThis.navigator;

const withClipboard = (writeText: (text: string) => Promise<void>) =>
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { clipboard: { writeText } },
  });

const refused = () => withClipboard(() => Promise.reject(new Error("denied")));

afterEach(() => {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: original,
  });
});

describe("copyWithNotice", () => {
  test("shows the notice once the text is on the clipboard", async () => {
    const show = spyOn(panelToasts, "show").mockImplementation(() => undefined);
    withClipboard(() => Promise.resolve());
    await copyWithNotice("copy:x", "Link copied", "x");
    expect(show.mock.calls.map(([toast]) => toast.id)).toEqual(["copy:x"]);
    show.mockRestore();
  });

  test("shows one failure toast and logs when the clipboard refuses", async () => {
    const show = spyOn(panelToasts, "show").mockImplementation(() => undefined);
    const log = spyOn(console, "error").mockImplementation(() => undefined);
    refused();
    await copyWithNotice("copy:x", "Link copied", "x");
    expect(
      show.mock.calls.map(([toast, duration]) => [toast.id, duration])
    ).toEqual([["copy:x", Number.POSITIVE_INFINITY]]);
    expect(log.mock.calls.map(([message]) => message)).toEqual(["Copy failed"]);
    show.mockRestore();
    log.mockRestore();
  });
});
