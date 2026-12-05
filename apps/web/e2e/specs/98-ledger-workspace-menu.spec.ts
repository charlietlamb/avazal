import { expect, type Locator, type Page } from "@playwright/test";
import { expectHydrated } from "../hydration";
import {
  ALTERNATIVE,
  activeSession,
  CURRENT,
  OUTSIDER,
  test,
} from "../ledger/support/workspace-menu-fixture";

test.skip(!process.env.VITE_LEDGER_API_URL, "needs a live Ledger stack");
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(120_000);

const LOADED = 60_000;
const CHANGE_WORKSPACE = "Change workspace";
const SETTINGS = "Workspace settings";
const CREATE_OR_ADD = /\b(add|create|new)\b.*workspace/i;
const AUTH_ORGANIZATION = "/api/auth/organization";
const SHOTS = process.env.LEDGER_WORKSPACE_MENU_SHOTS;

const trigger = (page: Page, name = CURRENT.name) =>
  page.getByRole("button", { name, exact: true });
const item = (page: Page, name: string) =>
  page.getByRole("menuitem", { name, exact: true });
const menuContaining = (row: Locator) =>
  row.page().getByRole("menu").filter({ has: row });

const expectLogo = async (container: Locator, logo: string) => {
  const image = container.locator(`img[src="${logo}"]`);
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
};

const openLog = async (page: Page) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Log", exact: true })
  ).toBeVisible({
    timeout: LOADED,
  });
};

const shoot = (page: Page, name: string) =>
  page.screenshot({
    animations: "disabled",
    path: SHOTS
      ? `${SHOTS}/${name}.png`
      : test.info().outputPath(`${name}.png`),
  });

test("one membership shows Workspace settings but no switch or creation action", async ({
  page,
  signedIn: _signedIn,
}) => {
  const listed = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `${AUTH_ORGANIZATION}/list`
  );
  await openLog(page);
  const active = trigger(page);
  await expectHydrated(active);
  await active.click();
  expect((await listed).ok()).toBe(true);

  const settings = item(page, SETTINGS);
  await expect(settings).toBeVisible();
  await expect(item(page, CHANGE_WORKSPACE)).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: CREATE_OR_ADD })).toHaveCount(
    0
  );
  await settings.click();
  await expect(page).toHaveURL((url) => url.pathname === "/settings/general");
});

test("the workspace menu shows saved logos and switches by keyboard without replacing the session", async ({
  page,
  workspaceIds,
}) => {
  const before = await activeSession(page);
  await openLog(page);
  const active = trigger(page);
  await expectHydrated(active);
  await expectLogo(active, CURRENT.logo);

  const change = item(page, CHANGE_WORKSPACE);
  const settings = item(page, SETTINGS);
  await active.press("ArrowDown");
  await expect(change).toBeVisible();
  await page.keyboard.press("Home");
  await expect(change).toBeFocused();
  const root = menuContaining(settings);
  await expectLogo(root, CURRENT.logo);
  await expect(
    settings.locator("xpath=preceding-sibling::*[1]")
  ).toHaveAttribute("role", "separator");
  await shoot(page, "ledger-workspace-menu-desktop");

  await page.keyboard.press("ArrowRight");
  const current = item(page, CURRENT.name);
  const alternative = item(page, ALTERNATIVE.name);
  await expect(current).toBeDisabled();
  await expect(current).toHaveAttribute("aria-current", "true");
  await expect(current.locator("svg")).toBeVisible();
  await expectLogo(current, CURRENT.logo);
  await expectLogo(alternative, ALTERNATIVE.logo);
  await expect(alternative).toBeEnabled();
  await expect(menuContaining(alternative).getByRole("menuitem")).toHaveCount(
    2
  );
  await expect(item(page, OUTSIDER)).toHaveCount(0);
  await shoot(page, "ledger-workspace-switcher-desktop");

  await page.keyboard.press("Escape");
  await expect(alternative).toBeHidden();
  await expect(change).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await expect(active).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(change).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(alternative).toBeVisible();
  await page.keyboard.press("n");
  await expect(alternative).toBeFocused();
  await page.keyboard.press("Enter");

  const switched = trigger(page, ALTERNATIVE.name);
  await expect(switched).toBeVisible({ timeout: LOADED });
  await expectLogo(switched, ALTERNATIVE.logo);
  await expect(
    page
      .getByRole("navigation", { name: "Dashboard" })
      .getByRole("button", { name: before.name })
  ).toBeVisible();
  expect(await activeSession(page)).toEqual({
    ...before,
    organizationId: workspaceIds.alternative,
  });
  await switched.click();
  await expectLogo(menuContaining(settings), ALTERNATIVE.logo);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("workspace menus fit and switch on a phone; nonmembers are denied by auth", async ({
    page,
    workspaceIds,
  }) => {
    const before = await activeSession(page);
    const listed = await page.request.get(`${AUTH_ORGANIZATION}/list`);
    expect(listed.ok()).toBe(true);
    const organizations: { id: string }[] = await listed.json();
    expect(organizations.map(({ id }) => id).sort()).toEqual(
      [before.organizationId, workspaceIds.alternative].sort()
    );

    await openLog(page);
    const toggle = page.getByRole("button", {
      name: "Toggle sidebar",
      exact: true,
    });
    await expectHydrated(toggle);
    await toggle.tap();
    await trigger(page).tap();
    await expect(menuContaining(item(page, SETTINGS))).toBeInViewport({
      ratio: 1,
    });
    await shoot(page, "ledger-workspace-menu-narrow");
    await item(page, CHANGE_WORKSPACE).tap();
    const alternative = item(page, ALTERNATIVE.name);
    await expect(menuContaining(alternative)).toBeInViewport({ ratio: 1 });
    await shoot(page, "ledger-workspace-switcher-narrow");
    await alternative.tap();
    await expect
      .poll(() =>
        activeSession(page).then(({ organizationId }) => organizationId)
      )
      .toBe(workspaceIds.alternative);

    const denied = await page.request.post(`${AUTH_ORGANIZATION}/set-active`, {
      data: { organizationId: workspaceIds.outsider },
      headers: { origin: new URL(page.url()).origin },
    });
    expect(denied.status()).toBe(403);
    expect(await denied.json()).toMatchObject({
      code: "USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION",
    });
    expect((await activeSession(page)).organizationId).not.toBe(
      workspaceIds.outsider
    );
  });
});
