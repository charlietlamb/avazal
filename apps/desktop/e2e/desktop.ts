import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type Browser,
  type ElectronApplication,
  _electron as electron,
  expect,
  type Page,
} from "@playwright/test";
import electronBinary from "electron";

const APP_DIR = fileURLToPath(new URL("..", import.meta.url));
const SIGN_IN_TIMEOUT_MS = 60_000;
const CONTINUE_AS = /^Continue as /;

interface OpenedWindow {
  __opened?: string[];
}

export interface Desktop {
  readonly app: ElectronApplication;
  readonly nextExternalUrl: () => Promise<string>;
  readonly openDeepLink: (url: string) => Promise<void>;
  readonly window: Page;
}

export const launchDesktop = async (
  userData = mkdtempSync(join(tmpdir(), "avazal-desktop-"))
): Promise<Desktop> => {
  const app = await electron.launch({
    executablePath: electronBinary as unknown as string,
    args: ["--use-mock-keychain", APP_DIR],
    env: {
      ...process.env,
      AVAZAL_BACKGROUND: "1",
      AVAZAL_HIDDEN: "1",
      AVAZAL_USER_DATA: userData,
    },
  });
  await app.evaluate(({ shell }) => {
    const store = globalThis as OpenedWindow;
    store.__opened = [];
    shell.openExternal = (url: string) => {
      store.__opened?.push(url);
      return Promise.resolve();
    };
  });
  const window = await app.firstWindow();
  const nextExternalUrl = async () => {
    let url: string | undefined;
    await expect
      .poll(async () => {
        url = await app.evaluate(() =>
          (globalThis as OpenedWindow).__opened?.shift()
        );
        return url;
      })
      .toBeTruthy();
    return url as string;
  };
  const openDeepLink = (url: string) =>
    app.evaluate(({ app: electronApp }, link) => {
      electronApp.emit("open-url", { preventDefault: () => undefined }, link);
    }, url);
  return { app, window, nextExternalUrl, openDeepLink };
};

export type BrowserSignIn = (page: Page, origin: string) => Promise<void>;

const asTestOrg: BrowserSignIn = async (page, origin) => {
  const devSignIn = await page.request.post(`${origin}/api/dev/sign-in`, {
    headers: { origin },
    timeout: SIGN_IN_TIMEOUT_MS,
  });
  expect(devSignIn.ok()).toBe(true);
};

export const signInDesktop = async (
  desktop: Desktop,
  browser: Browser,
  signInBrowser: BrowserSignIn = asTestOrg
) => {
  await desktop.window
    .getByRole("button", { name: "Sign in with Google" })
    .click();
  const signInUrl = await desktop.nextExternalUrl();
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInBrowser(page, new URL(signInUrl).origin);
  await page.goto(signInUrl);
  const transfer = page.waitForResponse((response) =>
    response.url().includes("/api/auth/electron/transfer-user")
  );
  await page.getByRole("button", { name: CONTINUE_AS }).click();
  const { electron_authorization_code: identifier } = (await (
    await transfer
  ).json()) as { electron_authorization_code: string };
  const state = new URL(signInUrl).searchParams.get("state");
  const token = Buffer.from(JSON.stringify({ identifier, state })).toString(
    "base64url"
  );
  await context.close();
  await desktop.openDeepLink(
    `com.avazal.desktop://auth/callback#token=${token}`
  );
  await expect(desktop.window.locator("[data-design=sidebar]")).toBeVisible({
    timeout: SIGN_IN_TIMEOUT_MS,
  });
};
