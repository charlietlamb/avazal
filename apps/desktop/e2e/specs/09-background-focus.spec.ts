import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { launchDesktop } from "../desktop";

const aerospace = (...args: string[]) =>
  execFileSync("/opt/homebrew/bin/aerospace", args, {
    encoding: "utf8",
  }).trim();

test("hidden QA never shows a window or takes focus", async () => {
  test.skip(process.platform !== "darwin");
  const observations: { readonly time: number; readonly window: string }[] = [];
  const observe = () =>
    observations.push({
      time: Date.now(),
      window: aerospace(
        "list-windows",
        "--focused",
        "--format",
        "%{window-id} %{app-bundle-id} %{workspace}"
      ),
    });
  observe();
  const timer = setInterval(observe, 100);
  let desktop: Awaited<ReturnType<typeof launchDesktop>> | undefined;
  try {
    desktop = await launchDesktop();
    await expect.poll(() => observations.length).toBeGreaterThan(5);
    observe();
    expect(
      observations.every(
        ({ window }) => !window.includes("com.avazal.desktop.qa")
      )
    ).toBe(true);
    expect(await desktop.focusEvents()).toEqual([]);
    expect(
      await desktop.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().some(
          (window) =>
            window.isFocused() || window.isVisible() || window.isFocusable()
        )
      )
    ).toBe(false);
    await test.info().attach("focus", {
      body: JSON.stringify(observations),
      contentType: "application/json",
    });
  } finally {
    clearInterval(timer);
    await desktop?.app.close();
  }
});
