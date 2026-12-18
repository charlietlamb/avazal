import { execFileSync } from "node:child_process";
import { createWriteStream, rmSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { type Browser, expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const APP = process.env.E2E_UPDATE_APP ?? "";
const BUILDS = process.env.E2E_UPDATE_BUILDS ?? "";
const FEED = process.env.E2E_UPDATE_FEED ?? "";
const OLD = process.env.E2E_UPDATE_OLD ?? "";
const NEW = process.env.E2E_UPDATE_NEW ?? "";
const NEWER = process.env.E2E_UPDATE_NEWER ?? "";
const OTHER = process.env.E2E_UPDATE_OTHER ?? "";
const NAME = basename(APP, ".app");
const DOWNLOAD_MS = 180_000;
const RELAUNCH_MS = 120_000;
const QUIET_MS = 5000;
const WAKE_AFTER_MS = 11 * 60 * 1000;
const LEAVE = 0;
const STAY = 1;
const LATER = 1;
const CHECK_FOR_UPDATES = "Check for Updates…";
const LOCKED_DIR = join(homedir(), "Applications", "Avazal Update QA locked");
const LOCKED = join(LOCKED_DIR, `${NAME}.app`);

test.skip(APP === "", "needs the packaged builds from e2e/update/run.sh");
test.describe.configure({ mode: "serial" });
test.setTimeout(900_000);

type FeedMode = "ok" | "down" | "corrupt" | "stall";

interface FeedState {
  readonly served: Record<string, number>;
}

interface Recorded {
  __dialogs?: string[];
  __leaveChoice?: number;
  __leavePrompts?: number;
}

const setFeed = async (release: string, mode: FeedMode = "ok") => {
  const response = await fetch(`${FEED}/__feed`, {
    method: "POST",
    body: JSON.stringify({ release, mode }),
  });
  expect(response.ok).toBe(true);
};

const requests = async (suffix: string) => {
  const { served } = (await (
    await fetch(`${FEED}/__feed`)
  ).json()) as FeedState;
  return Object.entries(served)
    .filter(([path]) => path.endsWith(suffix))
    .reduce((total, [, count]) => total + count, 0);
};

const zipRequests = () => requests(".zip");

const checks = () => requests("latest-mac.yml");

const quietly = (command: string, args: readonly string[]) => {
  try {
    execFileSync(command, args, { stdio: "ignore" });
  } catch {
    return;
  }
};

const running = () => {
  try {
    return execFileSync("pgrep", ["-f", `${APP}/Contents/MacOS/`]).length > 0;
  } catch {
    return false;
  }
};

const stopInstalled = async () => {
  quietly("pkill", ["-f", `${APP}/Contents/MacOS/`]);
  await expect.poll(running, { timeout: RELAUNCH_MS }).toBe(false);
};

const installFresh = async (version = OLD) => {
  await stopInstalled();
  const library = join(homedir(), "Library");
  for (const path of [
    APP,
    join(library, "Application Support", NAME),
    join(library, "Caches", "com.avazal.desktop.updateqa"),
    join(library, "Caches", "com.avazal.desktop.updateqa.ShipIt"),
    join(library, "Caches", "@avazaldesktop-updater"),
  ]) {
    rmSync(path, { recursive: true, force: true });
  }
  execFileSync("ditto", [
    join(BUILDS, version, "mac-arm64", `${NAME}.app`),
    APP,
  ]);
};

const bundleVersion = () =>
  execFileSync(
    "plutil",
    [
      "-extract",
      "CFBundleShortVersionString",
      "raw",
      `${APP}/Contents/Info.plist`,
    ],
    { encoding: "utf8" }
  ).trim();

const recordDialogs = (desktop: Desktop, response = LATER) =>
  desktop.app.evaluate(({ dialog }, choice) => {
    const store = globalThis as Recorded;
    store.__dialogs = [];
    dialog.showMessageBox = ((...args: unknown[]) => {
      const options = args.at(-1) as { message: string };
      store.__dialogs?.push(options.message);
      return Promise.resolve({ response: choice, checkboxChecked: false });
    }) as typeof dialog.showMessageBox;
  }, response);

const dialogs = (desktop: Desktop) =>
  desktop.app.evaluate(() => (globalThis as Recorded).__dialogs ?? []);

const checkForUpdates = (desktop: Desktop) =>
  desktop.app.evaluate(({ Menu }, label) => {
    const items = Menu.getApplicationMenu()?.items[0]?.submenu?.items ?? [];
    items.find((item) => item.label === label)?.click();
  }, CHECK_FOR_UPDATES);

const wakeAfterAnHour = (desktop: Desktop) =>
  desktop.app.evaluate(({ powerMonitor }, ahead) => {
    const now = Date.now;
    Date.now = () => now() + ahead;
    powerMonitor.emit("resume");
    Date.now = now;
  }, WAKE_AFTER_MS);

const updateButton = (desktop: Desktop) =>
  desktop.window.getByRole("button", { name: "Restart to update Avazal" });

const downloadButton = (desktop: Desktop) =>
  desktop.window.getByRole("button", { name: "Download the new Avazal" });

const expectReady = async (desktop: Desktop, version: string) => {
  const update = updateButton(desktop);
  await expect(update).toBeVisible({ timeout: DOWNLOAD_MS });
  await expect(update).toHaveAttribute(
    "title",
    `Restart to update to Avazal ${version}`
  );
  return update;
};

const expectNoUpdateAction = async (desktop: Desktop) => {
  await expect(updateButton(desktop)).toHaveCount(0);
  await expect(downloadButton(desktop)).toHaveCount(0);
};

const launchLogged = async (app = APP) => {
  const desktop = await launchDesktop(null, app);
  const log = createWriteStream(test.info().outputPath("main.log"), {
    flags: "a",
  });
  desktop.app.process().stdout?.pipe(log);
  desktop.app.process().stderr?.pipe(log);
  return desktop;
};

const launchSignedIn = async (browser: Browser) => {
  const desktop = await launchLogged();
  await signInDesktop(desktop, browser);
  return desktop;
};

const restartInto = async (desktop: Desktop, version: string) => {
  const closed = desktop.app.waitForEvent("close");
  await updateButton(desktop).click();
  await closed;
  await expect.poll(bundleVersion, { timeout: RELAUNCH_MS }).toBe(version);
  await expect.poll(running, { timeout: RELAUNCH_MS }).toBe(true);
};

const reopen = async () => {
  await stopInstalled();
  const desktop = await launchLogged();
  await expect(
    desktop.window.locator("[data-design=sidebar], [data-design=chat-sidebar]")
  ).toBeVisible({ timeout: RELAUNCH_MS });
  return desktop;
};

const screenshot = (desktop: Desktop, name: string) =>
  desktop.window.screenshot({ path: test.info().outputPath(`${name}.png`) });

test.afterEach(async () => {
  await stopInstalled();
});

test("Update restarts into each new release in turn and keeps the session @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(NEW);
  const desktop = await launchSignedIn(browser);
  expect(await desktop.app.evaluate(({ app }) => app.getVersion())).toBe(OLD);
  await expectReady(desktop, NEW);
  await screenshot(desktop, "update-ready");
  await restartInto(desktop, NEW);
  await setFeed(NEWER);
  const updated = await reopen();
  expect(await updated.app.evaluate(({ app }) => app.getVersion())).toBe(NEW);
  await expectReady(updated, NEWER);
  await screenshot(updated, "second-update-ready");
  await restartInto(updated, NEWER);
  const latest = await reopen();
  await expect(
    latest.window.getByRole("button", { name: "Sign in with Google" })
  ).toHaveCount(0);
  await expectNoUpdateAction(latest);
  await screenshot(latest, "after-second-update");
});

test("an update installs on quit when Update is never clicked @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(NEW);
  const desktop = await launchSignedIn(browser);
  await expectReady(desktop, NEW);
  await desktop.app.close();
  await expect.poll(bundleVersion, { timeout: RELAUNCH_MS }).toBe(NEW);
  expect(running()).toBe(false);
});

test("Update twice in a row restarts once into the new release @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(NEW);
  const desktop = await launchSignedIn(browser);
  const update = await expectReady(desktop, NEW);
  const closed = desktop.app.waitForEvent("close");
  await update.click();
  await update.click({ timeout: 2000 }).catch(() => undefined);
  await closed;
  await expect.poll(bundleVersion, { timeout: RELAUNCH_MS }).toBe(NEW);
  await expect.poll(running, { timeout: RELAUNCH_MS }).toBe(true);
  const relaunched = await reopen();
  await expectNoUpdateAction(relaunched);
});

test("Update survives reloading the window @macos", async ({ browser }) => {
  await installFresh();
  await setFeed(NEW);
  const desktop = await launchSignedIn(browser);
  await expectReady(desktop, NEW);
  await desktop.window.reload();
  await expectReady(desktop, NEW);
  await restartInto(desktop, NEW);
});

test("an unreachable feed stays silent and Check for Updates recovers @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(NEW, "down");
  const desktop = await launchSignedIn(browser);
  await recordDialogs(desktop);
  await desktop.window.waitForTimeout(QUIET_MS);
  await expectNoUpdateAction(desktop);
  await checkForUpdates(desktop);
  await expect
    .poll(() => dialogs(desktop))
    .toEqual(["Could not check for updates"]);
  await setFeed(NEW);
  await checkForUpdates(desktop);
  await expect
    .poll(() => dialogs(desktop), { timeout: DOWNLOAD_MS })
    .toContain(`Downloading ${NAME} ${NEW}`);
  await expectReady(desktop, NEW);
  await expect
    .poll(() => dialogs(desktop))
    .toEqual([
      "Could not check for updates",
      `Downloading ${NAME} ${NEW}`,
      `${NAME} ${NEW} is ready to install`,
    ]);
  await checkForUpdates(desktop);
  await expect
    .poll(() => dialogs(desktop))
    .toContain(`${NAME} ${NEW} is ready to install`);
  await expectReady(desktop, NEW);
});

test("a corrupt download never offers a restart and the next check recovers @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(NEW, "corrupt");
  const desktop = await launchSignedIn(browser);
  await recordDialogs(desktop);
  await expect.poll(zipRequests, { timeout: DOWNLOAD_MS }).toBeGreaterThan(0);
  await desktop.window.waitForTimeout(QUIET_MS);
  await expectNoUpdateAction(desktop);
  await setFeed(NEW);
  await checkForUpdates(desktop);
  await expectReady(desktop, NEW);
  await restartInto(desktop, NEW);
});

test("quitting halfway through a download resumes cleanly on the next launch @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(NEW, "stall");
  const desktop = await launchSignedIn(browser);
  await expect.poll(zipRequests, { timeout: DOWNLOAD_MS }).toBeGreaterThan(0);
  const started = Date.now();
  await desktop.app.close();
  expect(Date.now() - started).toBeLessThan(QUIET_MS * 2);
  expect(bundleVersion()).toBe(OLD);
  await setFeed(NEW);
  const relaunched = await launchLogged();
  await expectReady(relaunched, NEW);
  await restartInto(relaunched, NEW);
});

test("waking with an update waiting leaves it alone so Update still installs @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(NEW);
  const desktop = await launchSignedIn(browser);
  await expectReady(desktop, NEW);
  await setFeed(NEWER);
  await wakeAfterAnHour(desktop);
  await desktop.window.waitForTimeout(QUIET_MS);
  expect(await checks()).toBe(0);
  await restartInto(desktop, NEW);
});

test("an install the user cannot replace offers the download @macos", async ({
  browser,
}) => {
  await installFresh();
  rmSync(LOCKED_DIR, { recursive: true, force: true });
  execFileSync("mkdir", ["-p", LOCKED_DIR]);
  execFileSync("ditto", [APP, LOCKED]);
  execFileSync("chmod", ["555", LOCKED_DIR]);
  try {
    await setFeed(NEW);
    const desktop = await launchLogged(LOCKED);
    await signInDesktop(desktop, browser);
    await recordDialogs(desktop);
    await expect(downloadButton(desktop)).toBeVisible({
      timeout: DOWNLOAD_MS,
    });
    await checkForUpdates(desktop);
    await expect
      .poll(() => dialogs(desktop))
      .toEqual([`${NAME} ${NEW} can't install itself`]);
    await desktop.app.close();
  } finally {
    execFileSync("chmod", ["755", LOCKED_DIR]);
    rmSync(LOCKED_DIR, { recursive: true, force: true });
  }
});

test("an unsent draft asks once and Update still restarts @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(NEW);
  const desktop = await launchSignedIn(browser);
  const update = await expectReady(desktop, NEW);
  await desktop.app.evaluate(({ dialog }, stay) => {
    const store = globalThis as Recorded;
    store.__leavePrompts = 0;
    store.__leaveChoice = stay;
    dialog.showMessageBoxSync = (() => {
      store.__leavePrompts = (store.__leavePrompts ?? 0) + 1;
      return store.__leaveChoice ?? stay;
    }) as typeof dialog.showMessageBoxSync;
  }, STAY);
  await desktop.window.evaluate(() =>
    window.addEventListener("beforeunload", (event) => event.preventDefault())
  );
  await update.click();
  await expect
    .poll(() =>
      desktop.app.evaluate(() => (globalThis as Recorded).__leavePrompts)
    )
    .toBe(1);
  await desktop.window.waitForTimeout(QUIET_MS);
  expect(running()).toBe(true);
  expect(bundleVersion()).toBe(OLD);
  await expectReady(desktop, NEW);
  await desktop.app.evaluate((_electron, leave) => {
    (globalThis as Recorded).__leaveChoice = leave;
  }, LEAVE);
  await restartInto(desktop, NEW);
});

test("a release macOS refuses to install offers the download instead of a dead restart @macos", async ({
  browser,
}) => {
  await installFresh();
  await setFeed(OTHER);
  const desktop = await launchSignedIn(browser);
  const download = downloadButton(desktop);
  await expect(download).toBeVisible({ timeout: DOWNLOAD_MS });
  await expect(download).toHaveAttribute(
    "title",
    `Download Avazal ${NEW} and replace this version in Applications`
  );
  await expect(updateButton(desktop)).toHaveCount(0);
  await screenshot(desktop, "update-rejected");
  await download.click();
  expect(await desktop.nextExternalUrl()).toBe(
    `${process.env.MAIN_VITE_AVAZAL_WEB_URL}/download`
  );
  await desktop.app.close();
  expect(bundleVersion()).toBe(OLD);
  const relaunched = await launchLogged();
  await expect(downloadButton(relaunched)).toBeVisible({
    timeout: DOWNLOAD_MS,
  });
  expect(bundleVersion()).toBe(OLD);
});
