import { expect, test } from "@playwright/test";
import {
  type Desktop,
  deepLink,
  launchDesktop,
  signInDesktop,
} from "../desktop";

const WORKSPACE_HOME = "app://avazal/w";

let desktop: Desktop;

test.beforeEach(async () => {
  desktop = await launchDesktop();
});

test.afterEach(async () => {
  await desktop.app.close();
});

test("the window is hardened and served from the app protocol", async () => {
  const { window } = desktop;
  await expect(window).toHaveURL(WORKSPACE_HOME);
  await expect(
    window.getByRole("button", { name: "Sign in with Google" })
  ).toBeVisible();
  expect(
    await window.evaluate(() =>
      document.documentElement.hasAttribute("data-desktop")
    )
  ).toBe(true);
  expect(
    await window.evaluate(() => ({
      require: typeof (window as { require?: unknown }).require,
      process: typeof (window as { process?: unknown }).process,
    }))
  ).toEqual({ require: "undefined", process: "undefined" });
});

test("the app root redirects to Workspace", async () => {
  const { window } = desktop;
  await window.goto("app://avazal/");
  await expect(window).toHaveURL(WORKSPACE_HOME);
  await expect(
    window.getByRole("button", { name: "Sign in with Google" })
  ).toBeVisible();
});

test("signs in through the browser handoff and streams live mail", async ({
  browser,
}) => {
  await signInDesktop(desktop, browser);
  const { window } = desktop;
  await expect(window.locator("[data-thread]").first()).toBeVisible();
  const stream = await window.evaluate(
    () =>
      new Promise<string>((done) => {
        const events = new EventSource("/v1/mail/events");
        events.onopen = () => {
          events.close();
          done("open");
        };
        events.onerror = () => {
          events.close();
          done("error");
        };
      })
  );
  expect(stream).toBe("open");
  const cookie = await window.evaluate(() => document.cookie);
  expect(cookie).not.toContain("session_token");
});

test("a replayed or forged handoff is rejected", async ({ browser }) => {
  await signInDesktop(desktop, browser);
  const forged = Buffer.from(
    JSON.stringify({ identifier: "forged", state: "forged" })
  ).toString("base64url");
  await desktop.openDeepLink(deepLink(`auth/callback#token=${forged}`));
  await expect(desktop.window.locator("[data-design=sidebar]")).toBeVisible();
});

test("an open link reopens a closed window at its path", async () => {
  const { app, window } = desktop;
  await expect(window.locator("h1")).toBeVisible();
  await app.evaluate(({ app: electronApp, BrowserWindow }) => {
    const loaded: string[] = [];
    (globalThis as { __loaded?: string[] }).__loaded = loaded;
    electronApp.once("browser-window-created", (_event, created) => {
      created.webContents.once("did-navigate", (_navigation, url) =>
        loaded.push(url)
      );
    });
    for (const open of BrowserWindow.getAllWindows()) {
      open.destroy();
    }
  });
  await desktop.openDeepLink(
    deepLink(`open?path=${encodeURIComponent("/settings")}`)
  );
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) => ({
        loaded: (globalThis as { __loaded?: string[] }).__loaded,
        windows: BrowserWindow.getAllWindows().length,
      }))
    )
    .toEqual({ loaded: ["app://avazal/w/settings"], windows: 1 });
});
