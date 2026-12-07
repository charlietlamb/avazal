import { expect, type Locator, type Page } from "@playwright/test";
import { expectHydrated } from "../hydration";
import {
  ALTERNATIVE,
  activeSession,
  CURRENT,
  OUTSIDER,
  test,
} from "../ledger/support/workspace-menu-fixture";
import { stackQuery } from "../support";

test.skip(!process.env.VITE_LEDGER_API_URL, "needs a live Ledger stack");
test.use({ colorScheme: "dark", storageState: { cookies: [], origins: [] } });
test.setTimeout(120_000);

const LOADED = 60_000;
const CREATE = "Create workspace";
const SETTINGS = "Workspace settings";
const CREATED = "Lumen Labs";
const AUTH_ORGANIZATION = "/api/auth/organization";
const NOTIFICATIONS = /Notifications/;
const SHOTS = process.env.LEDGER_WORKSPACE_MENU_SHOTS;

const trigger = (page: Page, name = CURRENT.name) =>
  page.getByRole("button", { name, exact: true });
const item = (page: Page, name: string) =>
  page.getByRole("menuitem", { name, exact: true });
const menuContaining = (row: Locator) =>
  row.page().getByRole("menu").filter({ has: row });
const createDialog = (page: Page) => page.getByRole("dialog", { name: CREATE });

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
  ).toBeVisible({ timeout: LOADED });
  const active = trigger(page);
  await expectHydrated(active);
  await page.evaluate(() => Reflect.set(window, "keptAlive", true));
  return active;
};

const stillLoaded = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => Reflect.get(window, "keptAlive")))
    .toBe(true);

const shoot = (page: Page, name: string) =>
  page.screenshot({
    animations: "disabled",
    path: SHOTS
      ? `${SHOTS}/${name}.png`
      : test.info().outputPath(`${name}.png`),
  });

test("one membership lists the active workspace with a check and offers creation", async ({
  page,
  signedIn: _signedIn,
}) => {
  const active = await openLog(page);
  await active.click();
  const current = item(page, CURRENT.name);
  await expect(current).toHaveAttribute("aria-current", "true");
  await expect(current.locator("svg")).toBeVisible();
  await expect(menuContaining(current).getByRole("menuitem")).toHaveCount(4);
  await expect(item(page, CREATE)).toBeVisible();
  await item(page, SETTINGS).click();
  await expect(page).toHaveURL((url) => url.pathname === "/settings/general");
});

test("the switcher lists every membership and switches by keyboard without a reload", async ({
  page,
  workspaceIds,
}) => {
  const before = await activeSession(page);
  const active = await openLog(page);
  await expectLogo(active, CURRENT.logo);

  await active.press("ArrowDown");
  const current = item(page, CURRENT.name);
  const alternative = item(page, ALTERNATIVE.name);
  await expect(alternative).toBeVisible();
  await expect(current).toHaveAttribute("aria-current", "true");
  await expect(alternative).not.toHaveAttribute("aria-current", "true");
  await expectLogo(current, CURRENT.logo);
  await expectLogo(alternative, ALTERNATIVE.logo);
  await expect(item(page, OUTSIDER)).toHaveCount(0);
  await expect(
    item(page, SETTINGS).locator("xpath=preceding-sibling::*[1]")
  ).toHaveAttribute("role", "separator");
  await shoot(page, "ledger-workspace-switcher-desktop");

  await page.keyboard.press("Escape");
  await expect(alternative).toBeHidden();
  await expect(active).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(current).toBeVisible();
  await page.keyboard.press("n");
  await expect(alternative).toBeFocused();
  await page.keyboard.press("Enter");

  const switched = trigger(page, ALTERNATIVE.name);
  await expect(switched).toBeVisible({ timeout: LOADED });
  await expectLogo(switched, ALTERNATIVE.logo);
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(
    page.getByRole("heading", { name: "Log", exact: true })
  ).toBeVisible();
  await stillLoaded(page);
  expect(await activeSession(page)).toEqual({
    ...before,
    organizationId: workspaceIds.alternative,
  });
  await shoot(page, "ledger-dashboard-after-switch-desktop");

  await switched.click();
  await expect(item(page, ALTERNATIVE.name)).toHaveAttribute(
    "aria-current",
    "true"
  );
});

test("creating a workspace makes it active and opens onboarding in place", async ({
  page,
  signedIn: _signedIn,
}) => {
  const before = await activeSession(page);
  const active = await openLog(page);
  await active.click();
  await item(page, CREATE).click();

  const dialog = createDialog(page);
  const name = dialog.getByRole("textbox", { name: "Name" });
  const submit = dialog.getByRole("button", { name: CREATE });
  await expect(name).toBeFocused();
  await expect(submit).toBeDisabled();
  await name.fill("   ");
  await expect(submit).toBeDisabled();
  await name.fill(CREATED);
  await expect(submit).toBeEnabled();
  await shoot(page, "ledger-create-workspace-dialog-desktop");

  try {
    await name.press("Enter");
    await expect(dialog).toBeHidden({ timeout: LOADED });
    const onboarding = page.getByRole("dialog", { name: "Pick your sources" });
    await expect(onboarding).toBeVisible({ timeout: LOADED });
    await shoot(page, "ledger-onboarding-after-create-desktop");
    await onboarding.getByRole("button", { name: "Later" }).click();
    await expect(trigger(page, CREATED)).toBeVisible({ timeout: LOADED });
    await stillLoaded(page);
    const after = await activeSession(page);
    expect(after.organizationId).not.toBe(before.organizationId);
    const [created] = await stackQuery<{ name: string; role: string }>(
      `SELECT o.name, m.role FROM organization o
       JOIN member m ON m.organization_id = o.id
       WHERE o.id = $1 AND m.user_id = $2`,
      [after.organizationId, after.userId]
    );
    expect(created).toEqual({ name: CREATED, role: "owner" });
    await shoot(page, "ledger-dashboard-after-create-desktop");
  } finally {
    await stackQuery(
      `DELETE FROM organization WHERE name = $1
       AND id IN (SELECT organization_id FROM member WHERE user_id = $2)`,
      [CREATED, before.userId]
    );
  }
});

test("a failed creation shows the error inline and keeps the dialog open", async ({
  page,
  signedIn: _signedIn,
}) => {
  const before = await activeSession(page);
  await page.route(`**${AUTH_ORGANIZATION}/create`, (route) =>
    route.fulfill({
      status: 403,
      contentType: "application/json",
      json: {
        code: "YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_ORGANIZATION",
        message: "You are not allowed to create a new organization",
      },
    })
  );
  const active = await openLog(page);
  await active.click();
  await item(page, CREATE).click();
  const dialog = createDialog(page);
  const name = dialog.getByRole("textbox", { name: "Name" });
  await name.fill(CREATED);
  await name.press("Enter");
  await expect(dialog.getByRole("alert")).toHaveText(
    "You are not allowed to create a new organization"
  );
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByRole("region", { name: NOTIFICATIONS })
  ).not.toContainText("access");
  await shoot(page, "ledger-create-workspace-error-desktop");
  await name.pressSequentially("!");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect((await activeSession(page)).organizationId).toBe(
    before.organizationId
  );
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("the switcher fits and switches on a phone; nonmembers are denied by auth", async ({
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

    await page.goto("/");
    const toggle = page.getByRole("button", {
      name: "Toggle sidebar",
      exact: true,
    });
    await expectHydrated(toggle);
    await toggle.tap();
    await trigger(page).tap();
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
