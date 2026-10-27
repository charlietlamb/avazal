import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { launchDesktop } from "../desktop";

const aerospace = (...args: string[]) =>
  execFileSync("/opt/homebrew/bin/aerospace", args, {
    encoding: "utf8",
  }).trim();

test("hidden QA never shows a window or takes focus", async () => {
  test.skip(process.platform !== "darwin" || !!process.env.E2E_DESKTOP_VISIBLE);
  const observations: { readonly time: number; readonly window: string }[] = [];
  const canObserveFocus = existsSync("/opt/homebrew/bin/aerospace");
  const observe = () => {
    if (!canObserveFocus) {
      return;
    }
    observations.push({
      time: Date.now(),
      window: aerospace(
        "list-windows",
        "--focused",
        "--format",
        "%{window-id} %{app-bundle-id} %{workspace}"
      ),
    });
  };
  observe();
  const timer = setInterval(observe, 100);
  let desktop: Awaited<ReturnType<typeof launchDesktop>> | undefined;
  try {
    desktop = await launchDesktop();
    if (canObserveFocus) {
      await expect.poll(() => observations.length).toBeGreaterThan(5);
    }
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
      body: JSON.stringify({
        osFocusSamplingAvailable: canObserveFocus,
        observations,
      }),
      contentType: "application/json",
    });
  } finally {
    clearInterval(timer);
    await desktop?.app.close();
  }
});
