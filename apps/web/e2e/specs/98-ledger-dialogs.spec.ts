import { expect, type Page } from "@playwright/test";
import { expectHydrated } from "../hydration";
import {
  activeSession,
  CURRENT,
  test,
} from "../ledger/support/workspace-menu-fixture";
import { stackQuery } from "../support";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.use({ colorScheme: "dark", storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const LOADED = 60_000;
const SUBMIT = "ControlOrMeta+Enter";
const CREATE = "Create workspace";
const CREATED = "Dialog Labs";
const KEY_NAME = `Dialog key ${Date.now().toString(36)}`;
const SHOTS = process.env.LEDGER_DIALOG_SHOTS;

const shoot = (page: Page, name: string) =>
  page.screenshot({
    animations: "disabled",
    path: SHOTS
      ? `${SHOTS}/${name}.png`
      : test.info().outputPath(`${name}.png`),
  });

const workspaceTrigger = (page: Page) =>
  page.getByRole("button", { name: CURRENT.name, exact: true });

const openCreateWorkspace = async (page: Page) => {
  const trigger = workspaceTrigger(page);
  await trigger.click();
  await page.getByRole("menuitem", { name: CREATE, exact: true }).click();
  return page.getByRole("dialog", { name: CREATE });
};

test("create workspace focuses its field, closes on Esc and submits on the shortcut", async ({
  page,
  signedIn: _signedIn,
}) => {
  const before = await activeSession(page);
  await page.goto("/log");
  await expectHydrated(workspaceTrigger(page));

  let dialog = await openCreateWorkspace(page);
  const name = dialog.getByRole("textbox", { name: "Name" });
  await expect(name).toBeFocused();
  await name.fill("testa");
  await shoot(page, "create-workspace");
  const submit = dialog.getByRole("button", { name: CREATE });
  await expect(submit.locator("kbd")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(workspaceTrigger(page)).toBeFocused();

  dialog = await openCreateWorkspace(page);
  await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue("");
  await expect(submit).toBeDisabled();
  await page.keyboard.press(SUBMIT);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox", { name: "Name" }).fill(CREATED);
  try {
    await page.keyboard.press(SUBMIT);
    await expect(dialog).toBeHidden({ timeout: LOADED });
    await expect
      .poll(() => activeSession(page).then((s) => s.organizationId), {
        timeout: LOADED,
      })
      .not.toBe(before.organizationId);
  } finally {
    await stackQuery(
      `DELETE FROM organization WHERE name = $1
       AND id IN (SELECT organization_id FROM member WHERE user_id = $2)`,
      [CREATED, before.userId]
    );
  }
});

test("invite member opens on Email and returns focus to Invite on Esc", async ({
  page,
  signedIn: _signedIn,
}) => {
  await page.goto("/settings/members");
  const invite = page.getByRole("button", { name: "Invite", exact: true });
  await expectHydrated(invite);
  await invite.click();
  const dialog = page.getByRole("dialog", { name: "Invite member" });
  await shoot(page, "invite-member");
  await expect(dialog.getByRole("textbox", { name: "Email" })).toBeFocused();
  await dialog.getByLabel("Role").click();
  await expect(page.getByRole("option", { name: "Owner" })).toBeVisible();
  await page.getByRole("option", { name: "Member" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(invite).toBeFocused();
});

test("invite submits the selected Owner role without sending mail", async ({
  page,
  signedIn: _signedIn,
}) => {
  const endpoint = "**/api/auth/organization/invite-member";
  await page.route(endpoint, (route) => route.fulfill({ json: {} }));
  await page.goto("/settings/members");
  const invite = page.getByRole("button", { name: "Invite", exact: true });
  await expectHydrated(invite);
  await invite.click();

  const dialog = page.getByRole("dialog", { name: "Invite member" });
  const email = "audit-owner@example.test";
  await dialog.getByRole("textbox", { name: "Email" }).fill(email);
  await dialog.getByLabel("Role").click();
  await page.getByRole("option", { name: "Owner" }).click();

  const request = page.waitForRequest(endpoint);
  await dialog.getByRole("button", { name: "Send invite" }).click();
  expect((await request).postDataJSON()).toMatchObject({
    email,
    role: "owner",
  });
  await expect(dialog).toBeHidden();
});

test("create key submits and dismisses with the shortcut", async ({
  page,
  signedIn: _signedIn,
}) => {
  await page.goto("/settings/api-keys");
  const open = page.getByRole("button", { name: "Create key" });
  await expectHydrated(open);
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Create key" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(KEY_NAME);
  await shoot(page, "create-key");
  await page.keyboard.press(SUBMIT);
  const created = page.getByRole("dialog", { name: "Key created" });
  await expect(created).toBeVisible({ timeout: LOADED });
  await shoot(page, "key-created");
  await page.keyboard.press(SUBMIT);
  await expect(created).toBeHidden();
  await page.getByRole("button", { name: `${KEY_NAME} actions` }).click();
  await page.getByRole("menuitem", { name: "Revoke key" }).click();
  await expect(page.getByText(KEY_NAME, { exact: true })).toBeHidden({
    timeout: LOADED,
  });
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("create workspace fits the screen", async ({
    page,
    signedIn: _signedIn,
  }) => {
    await page.goto("/log");
    const toggle = page.getByRole("button", {
      name: "Toggle sidebar",
      exact: true,
    });
    await expectHydrated(toggle);
    await toggle.tap();
    await workspaceTrigger(page).tap();
    await page.getByRole("menuitem", { name: CREATE, exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: CREATE });
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await dialog.getByRole("textbox", { name: "Name" }).fill("testa");
    await shoot(page, "create-workspace-phone");
  });
});
