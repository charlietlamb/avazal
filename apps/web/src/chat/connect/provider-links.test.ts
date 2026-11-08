import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { openExternal } from "./provider-links";

const original = Object.getOwnPropertyDescriptor(globalThis, "window");
afterEach(() => {
  if (original) {
    Object.defineProperty(globalThis, "window", original);
  } else {
    Reflect.deleteProperty(globalThis, "window");
  }
});

const stubWindow = () => {
  const tab = { close: mock(), location: { href: "" }, opener: {} };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { open: () => tab },
  });
  return tab;
};

test("a resolved link navigates the opened tab without an opener", async () => {
  const tab = stubWindow();
  openExternal(
    () =>
      Promise.resolve({
        appUrl: "slack://channel?team=T1&id=C1",
        webUrl: "https://slack.test/archives/C1",
      }),
    "Slack"
  );
  await Promise.resolve();
  await Promise.resolve();
  expect(tab.location.href).toBe("https://slack.test/archives/C1");
  expect(tab.opener).toBeNull();
});

test("a failed link closes the opened tab and shows one failure toast", async () => {
  const tab = stubWindow();
  const shown = spyOn(panelToasts, "show").mockImplementation(() => undefined);
  try {
    openExternal(() => Promise.reject(new Error("permalink failed")), "Slack");
    await Promise.resolve();
    await Promise.resolve();
    expect(tab.close).toHaveBeenCalledTimes(1);
    expect(
      shown.mock.calls.map(([toast, duration]) => [toast.id, duration])
    ).toEqual([["open-link", Number.POSITIVE_INFINITY]]);
  } finally {
    shown.mockRestore();
  }
});
