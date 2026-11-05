import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { panelToasts } from "@avazal/ui/lib/panel-toasts";
import { copyOrLog, copyWithNotice } from "./chat-toasts";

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

  test("rejects without a notice when the clipboard refuses", async () => {
    const show = spyOn(panelToasts, "show").mockImplementation(() => undefined);
    refused();
    await expect(copyWithNotice("copy:x", "Link copied", "x")).rejects.toThrow(
      "denied"
    );
    expect(show).not.toHaveBeenCalled();
    show.mockRestore();
  });
});

describe("copyOrLog", () => {
  test("logs a refused copy instead of dropping it", async () => {
    const log = spyOn(console, "error").mockImplementation(() => undefined);
    refused();
    await copyOrLog("copy:x", "Link copied", "x");
    expect(log.mock.calls.map(([message]) => message)).toEqual(["Copy failed"]);
    log.mockRestore();
  });
});
