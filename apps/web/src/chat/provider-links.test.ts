import { afterEach, expect, mock, spyOn, test } from "bun:test";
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
  openExternal(() =>
    Promise.resolve({
      appUrl: "slack://channel?team=T1&id=C1",
      webUrl: "https://slack.test/archives/C1",
    })
  );
  await Promise.resolve();
  await Promise.resolve();
  expect(tab.location.href).toBe("https://slack.test/archives/C1");
  expect(tab.opener).toBeNull();
});

test("a failed link closes the opened tab and logs the error", async () => {
  const tab = stubWindow();
  const logged = spyOn(console, "error").mockImplementation(() => undefined);
  const failure = new Error("permalink failed");
  try {
    openExternal(() => Promise.reject(failure));
    await Promise.resolve();
    await Promise.resolve();
    expect(tab.close).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith("Open link failed", failure);
  } finally {
    logged.mockRestore();
  }
});
