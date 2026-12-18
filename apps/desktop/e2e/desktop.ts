import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEV_DESKTOP_SCHEME } from "@avazal/schema/desktop/bridge";
import {
  type Browser,
  type ElectronApplication,
  _electron as electron,
  expect,
  type Page,
} from "@playwright/test";
import electronBinary from "electron";

export const deepLink = (path: string) => `${DEV_DESKTOP_SCHEME}://${path}`;

const APP_DIR = fileURLToPath(new URL("..", import.meta.url));
const SIGN_IN_TIMEOUT_MS = 60_000;
const CONTINUE_AS = /^Continue as /;

interface OpenedWindow {
  __focusEvents?: number[];
  __opened?: string[];
}

export interface Desktop {
  readonly app: ElectronApplication;
  readonly focusEvents: () => Promise<readonly number[]>;
  readonly nextExternalUrl: () => Promise<string>;
  readonly openDeepLink: (url: string) => Promise<void>;
  readonly window: Page;
}

export const clickMenuItem = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId);
    if (!item) {
      throw new Error(`menu item ${itemId} missing`);
    }
    item.click();
  }, id);

const packagedExecutable = (bundle: string) =>
  join(bundle, "Contents", "MacOS", basename(bundle, ".app"));

const desktopApiEnv = (): Record<string, string> => {
  const url = process.env.AVAZAL_API_URL ?? process.env.E2E_DESKTOP_API_URL;
  return url === undefined ? {} : { AVAZAL_API_URL: url };
};

export const launchDesktop = async (
  userData: string | null = mkdtempSync(join(tmpdir(), "avazal-desktop-")),
  packagedApp?: string,
  env: Record<string, string> = {},
  args: readonly string[] = []
): Promise<Desktop> => {
  const isolatedDisplay =
    Boolean(process.env.NSC_INSTANCE_ID) ||
    process.env.E2E_DESKTOP_DISPLAY === "xvfb" ||
    process.env.E2E_DESKTOP_DISPLAY === "headless";
  if (process.env.E2E_DESKTOP_VISIBLE && !isolatedDisplay) {
    throw new Error(
      "Visible Electron QA is disabled on this shared desktop. Run hidden tests instead."
    );
  }
  const executablePath =
    (packagedApp && packagedExecutable(packagedApp)) ??
    process.env.ELECTRON_EXEC_PATH ??
    (typeof electronBinary === "string" ? electronBinary : undefined);
  if (executablePath === undefined) {
    throw new Error("Electron executable is not configured");
  }
  const app = await electron.launch({
    executablePath,
    ...(process.env.E2E_DESKTOP_RECORD
      ? {
          recordVideo: {
            dir: join(APP_DIR, "e2e/test-results/videos"),
            size: { width: 1440, height: 1000 },
          },
        }
      : {}),
    args: [
      "--use-mock-keychain",
      ...(process.platform === "linux" ? ["--password-store=basic"] : []),
      ...(process.platform === "linux" && process.getuid?.() === 0
        ? ["--no-sandbox"]
        : []),
      ...(process.env.E2E_DESKTOP_DISPLAY === "headless"
        ? ["--ozone-platform=headless", "--no-sandbox"]
        : []),
      ...(process.env.E2E_DESKTOP_DEBUG_PORT
        ? [`--remote-debugging-port=${process.env.E2E_DESKTOP_DEBUG_PORT}`]
        : []),
      ...(process.env.E2E_GPU_MEMORY_MB
        ? [`--force-gpu-mem-available-mb=${process.env.E2E_GPU_MEMORY_MB}`]
        : []),
      ...args,
      ...(packagedApp ? [] : [APP_DIR]),
    ],
    env: {
      ...process.env,
      ...desktopApiEnv(),
      AVAZAL_BACKGROUND: process.env.E2E_DESKTOP_VISIBLE ? "" : "1",
      AVAZAL_HIDDEN: process.env.E2E_DESKTOP_VISIBLE ? "" : "1",
      ...(userData === null ? {} : { AVAZAL_USER_DATA: userData }),
      ...env,
    },
  });
  await app.evaluate(({ app: electronApp, BrowserWindow, shell }) => {
    const store = globalThis as OpenedWindow;
    store.__opened = [];
    const focusEvents: number[] = [];
    store.__focusEvents = focusEvents;
    const record = (window: import("electron").BrowserWindow) => {
      if (window.isFocused()) {
        focusEvents.push(Date.now());
      }
      window.on("focus", () => focusEvents.push(Date.now()));
    };
    electronApp.on("browser-window-created", (_event, window) =>
      record(window)
    );
    for (const window of BrowserWindow.getAllWindows()) {
      record(window);
    }
    shell.openExternal = (url: string) => {
      store.__opened?.push(url);
      return Promise.resolve();
    };
  });
  const window = await app.firstWindow();
  if (process.env.E2E_DESKTOP_VISIBLE) {
    await app.evaluate(({ app: electronApp, BrowserWindow }) => {
      if (process.platform === "darwin") {
        electronApp.setActivationPolicy("regular");
      }
      electronApp.focus({ steal: true });
      for (const window of BrowserWindow.getAllWindows()) {
        window.setFocusable(true);
        window.show();
        window.focus();
      }
    });
  }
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
  const focusEvents = () =>
    app.evaluate(() => (globalThis as OpenedWindow).__focusEvents ?? []);
  return { app, window, nextExternalUrl, openDeepLink, focusEvents };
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
  signInBrowser: BrowserSignIn = asTestOrg,
  ready = desktop.window.locator(
    "[data-design=sidebar], [data-design=chat-sidebar]"
  )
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
  await desktop.openDeepLink(deepLink(`auth/callback#token=${token}`));
  await expect(ready).toBeVisible({
    timeout: SIGN_IN_TIMEOUT_MS,
  });
};
