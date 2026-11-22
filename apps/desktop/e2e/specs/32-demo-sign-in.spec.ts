import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { type Desktop, launchDesktop } from "../desktop";

const DEMO_NAME = "Avazal Demo";
const TEST_ORG_EMAIL = "charlie@avazal.test";
const SCENARIO_ITEM = /^demo\.scenario\./;
const NEXT_MESSAGE = /Next message/;
const REPO_ROOT = resolve(import.meta.dirname, "../../../..");

let desktop: Desktop;
let userData: string;
let calls: string;

const signedInEmail = (window: Page) =>
  window.evaluate(async () => {
    const response = await fetch("/api/auth/get-session");
    const session = (await response.json()) as {
      user?: { email?: string };
    } | null;
    return session?.user?.email ?? null;
  });

const expectSettledSignIn = (window: Page) =>
  expect
    .poll(() => signedInEmail(window).catch(() => null))
    .toBe(TEST_ORG_EMAIL);

const demoCalls = () =>
  readFileSync(calls, { encoding: "utf8", flag: "a+" }).trim().split("\n");

const isDemoPage = (page: Page) => page.url().startsWith("data:");

const demoPage = async () => {
  await expect.poll(() => desktop.app.windows().some(isDemoPage)).toBe(true);
  return desktop.app.windows().find(isDemoPage) as Page;
};

const controlsPanel = () =>
  desktop.app
    .windows()
    .find((page) => page.url().includes("/dev/demo?embedded"));

const clickDemoItem = (id: string) =>
  desktop.app.evaluate(({ Menu }, itemId) => {
    Menu.getApplicationMenu()?.getMenuItemById(itemId)?.click();
  }, id);

test.beforeEach(async () => {
  userData = mkdtempSync(join(tmpdir(), "avazal-demo-"));
  calls = join(userData, "demo-calls.log");
  const script = join(userData, "demo.sh");
  writeFileSync(script, `#!/bin/bash\necho "$*" >> "${calls}"\n`);
  chmodSync(script, 0o755);
  desktop = await launchDesktop(userData, undefined, {
    AVAZAL_APP_NAME: DEMO_NAME,
    AVAZAL_DEMO_ROOT: REPO_ROOT,
    AVAZAL_DEMO_SCRIPT: script,
  });
});

test.afterEach(async () => {
  await desktop.app.close().catch(() => undefined);
});

test("a demo instance opens signed in as the test org in its own data dir", async () => {
  const { app, window } = desktop;
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  expect(await signedInEmail(window)).toBe(TEST_ORG_EMAIL);
  expect(
    await app.evaluate(({ app: electronApp }) => ({
      name: electronApp.getName(),
      userData: electronApp.getPath("userData"),
    }))
  ).toEqual({ name: DEMO_NAME, userData });
});

test("a signed-out demo instance signs back in as the test org from the sign-in button", async () => {
  const { window } = desktop;
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  const signedOut = await window.evaluate(async () => {
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    return response.ok;
  });
  expect(signedOut).toBe(true);
  expect(await signedInEmail(window)).toBeNull();
  await window.reload();
  await window.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  expect(await signedInEmail(window)).toBe(TEST_ORG_EMAIL);
});

const demoMenuItems = () =>
  desktop.app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()
      ?.items.find((item) => item.label === "Demo")
      ?.submenu?.items.filter((item) => item.type !== "separator")
      .map((item) => [item.label, item.accelerator ?? null, item.enabled])
  );

test("the Demo menu lists reset, live triggers, controls and stop", async () => {
  await expect.poll(demoMenuItems).toEqual([
    ["Reset Demo", "CmdOrCtrl+Shift+R", true],
    ["Reset with Fresh Dates", null, true],
    ["Next Message", "CmdOrCtrl+Shift+N", true],
    ["Scenario", null, true],
    ["Play Scenario", null, false],
    ["Stop Scenario", null, false],
    ["Show Demo Controls", "CmdOrCtrl+Shift+C", true],
    ["Open in Browser", null, true],
    ["Stop Demo and Quit", null, true],
  ]);
});

test("picking a scenario from the menu selects it and enables Play", async () => {
  const scenario = await desktop.app.evaluate(({ Menu }) => {
    const first =
      Menu.getApplicationMenu()?.getMenuItemById("demo.scenario")?.submenu
        ?.items[0];
    first?.click();
    return first?.id ?? null;
  });
  expect(scenario).toMatch(SCENARIO_ITEM);
  await expect
    .poll(() =>
      desktop.app.evaluate(({ Menu }, id) => {
        const menu = Menu.getApplicationMenu();
        return [
          menu?.getMenuItemById(id)?.checked,
          menu?.getMenuItemById("demo.play")?.enabled,
        ];
      }, scenario ?? "")
    )
    .toEqual([true, true]);
});

test("Show Demo Controls opens an always-on-top window whose Reset resets in place", async () => {
  const { app, window } = desktop;
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  await clickDemoItem("demo.controls");
  const controls = await demoPage();
  await expect(controls).toHaveTitle("Demo controls");
  await expect(controls.locator("#status")).toHaveText("Running");
  await expect.poll(controlsPanel, { timeout: 20_000 }).toBeDefined();
  const panel = controlsPanel() as Page;
  await expect(controls.getByText("Live triggers are coming")).toBeHidden();
  await expect(panel.getByRole("button", { name: NEXT_MESSAGE })).toBeVisible();
  await expect(panel.getByRole("combobox", { name: "Scenario" })).toBeVisible();
  await app.evaluate(({ BrowserWindow }) => {
    for (const each of BrowserWindow.getAllWindows()) {
      if (each.getTitle() === "Demo controls") {
        each.setContentSize(320, 640);
      }
    }
  });
  await expect
    .poll(() =>
      panel.evaluate(() => [
        globalThis.innerWidth,
        document.documentElement.scrollWidth <= globalThis.innerWidth,
      ])
    )
    .toEqual([320, true]);
  await controls.screenshot({ path: test.info().outputPath("header.png") });
  await panel.screenshot({ path: test.info().outputPath("panel.png") });
  const onTop = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .filter((each) => each.getTitle() === "Demo controls")
      .map((each) => each.isAlwaysOnTop())
  );
  expect(onTop).toHaveLength(1);
  if (process.platform === "darwin") {
    expect(onTop).toEqual([true]);
  }

  await controls.locator("#reset").click();
  await expect.poll(demoCalls).toContain("reset");
  await expect(controls.locator("#reset")).toBeEnabled();
  await expectSettledSignIn(window);
});

test("Reset Demo resets the stack and storage in place and signs back in", async () => {
  const { app, window } = desktop;
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  await window.evaluate(() => localStorage.setItem("demo-marker", "before"));
  const windowsBefore = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) => window.id)
  );

  await clickDemoItem("demo.reset");

  await expect.poll(demoCalls).toContain("reset");
  await expect
    .poll(() =>
      window.evaluate(() => localStorage.getItem("demo-marker")).catch(() => "")
    )
    .toBeNull();
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  await expectSettledSignIn(window);
  expect(window.isClosed()).toBe(false);
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().map((window) => window.id)
      )
    )
    .toEqual(windowsBefore);

  await clickDemoItem("demo.reseed");
  await expect.poll(demoCalls).toContain("reset --reseed");
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  await expectSettledSignIn(window);
});

test("Stop Demo and Quit stops the stack and quits", async () => {
  const closed = desktop.app.waitForEvent("close");
  await clickDemoItem("demo.stop");
  await closed;
  expect(demoCalls()).toContain("down");
});
