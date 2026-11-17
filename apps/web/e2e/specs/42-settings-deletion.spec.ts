import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { stackQuery } from "../support";

const SCHEDULED = /Your account will be deleted on/;
const OWNERSHIP = /Transfer ownership or delete the workspace first/;
const REAUTHENTICATE = /sign out and sign in again/;
const WORKSPACE_SETTINGS = /\/settings\/organization$/;

const screenshot = async (page: Page, name: string) => {
  const directory = process.env.DELETION_SHOTS_DIR;
  if (directory) {
    await mkdir(directory, { recursive: true });
    await page.screenshot({
      path: join(directory, `${name}.png`),
      fullPage: true,
    });
  }
};

for (const theme of ["light", "dark"] as const) {
  test(`account scheduling and cancellation, workspace confirmation in ${theme}`, async ({
    page,
  }) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await page.goto("/settings/profile");
    const account = page.getByRole("region", {
      name: "Delete account",
      exact: true,
    });
    await expect(
      account.getByRole("button", { name: "Delete account", exact: true })
    ).toBeEnabled();
    await screenshot(page, `profile-${theme}`);
    await account
      .getByRole("button", { name: "Delete account", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Delete your account?" });
    await expect(dialog).toBeVisible();
    const submit = dialog.getByRole("button", { name: "Schedule deletion" });
    await expect(submit).toBeDisabled();
    await dialog.getByLabel("Confirm email").fill("not-my-email@example.com");
    await expect(submit).toBeDisabled();
    await dialog.getByLabel("Confirm email").fill("CHARLIE@AVAZAL.TEST");
    await expect(submit).toBeEnabled();
    await screenshot(page, `account-dialog-${theme}`);
    await submit.click();
    await expect(dialog).toHaveCount(0);
    await expect(account.getByText(SCHEDULED)).toBeVisible();
    await screenshot(page, `account-scheduled-${theme}`);
    await page.reload();
    await expect(account.getByText(SCHEDULED)).toBeVisible();
    await account.getByRole("button", { name: "Cancel deletion" }).click();
    await expect(
      account.getByRole("button", { name: "Delete account", exact: true })
    ).toBeEnabled();
    await page.goto("/settings/organization");
    const workspace = page.getByRole("region", {
      name: "Delete workspace",
      exact: true,
    });
    await expect(workspace).toBeVisible();
    await screenshot(page, `workspace-${theme}`);
    await workspace
      .getByRole("button", { name: "Delete workspace", exact: true })
      .click();
    const remove = page.getByRole("dialog", { name: "Delete this workspace?" });
    await remove.getByLabel("Workspace name").fill("avazal test");
    await expect(
      remove.getByRole("button", { name: "Delete workspace" })
    ).toBeDisabled();
    await remove.getByLabel("Workspace name").fill("Avazal Test");
    await expect(
      remove.getByRole("button", { name: "Delete workspace" })
    ).toBeEnabled();
    await screenshot(page, `workspace-dialog-${theme}`);
    await remove.getByRole("button", { name: "Cancel", exact: true }).click();
  });
}

test("deletion failures explain ownership and reauthentication without closing the dialog", async ({
  page,
}) => {
  await page.goto("/settings/profile");
  await page
    .getByRole("button", { name: "Delete account", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Delete your account?" });
  await dialog.getByLabel("Confirm email").fill("charlie@avazal.test");
  for (const error of [
    {
      status: 409,
      tag: "OwnershipTransferRequired",
      text: OWNERSHIP,
    },
    {
      status: 403,
      tag: "ReauthenticationRequired",
      text: REAUTHENTICATE,
    },
  ]) {
    await page.route("**/v1/account/deletion", (route) =>
      route.fulfill({ status: error.status, json: { _tag: error.tag } })
    );
    await dialog.getByRole("button", { name: "Schedule deletion" }).click();
    await expect(dialog.getByText(error.text)).toBeVisible();
    await page.unroute("**/v1/account/deletion");
  }
});

test("non-owners cannot see workspace deletion", async ({ page }) => {
  await page.route("**/v1/org/settings", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), role: "member" },
    });
  });
  await page.goto("/settings/organization");
  await expect(page.getByLabel("Name")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Delete workspace", exact: true })
  ).toHaveCount(0);
});

test("successful workspace removal returns to the existing home flow", async ({
  page,
}) => {
  const keyWarnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("same key")) {
      keyWarnings.push(message.text());
    }
  });
  const identity = await (
    await page.request.get("/api/auth/get-session")
  ).json();
  const workspace = { id: `org_deletion_${Date.now()}` };
  await stackQuery(
    "INSERT INTO organization (id, name, slug, created_at) VALUES ($1, 'Disposable workspace', $1, now())",
    [workspace.id]
  );
  await stackQuery(
    "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ($1, $2, $3, 'owner', now())",
    [`member_${workspace.id}`, workspace.id, identity.user.id]
  );
  await stackQuery(
    "UPDATE session SET active_organization_id = $1 WHERE user_id = $2",
    [workspace.id, identity.user.id]
  );
  await page.goto("/settings/organization");
  await expect(page.getByLabel("Name")).toHaveValue("Disposable workspace");
  await expect(page.locator("#organization-form")).toHaveCount(1);
  expect(keyWarnings).toEqual([]);
  await page
    .getByRole("button", { name: "Delete workspace", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Delete this workspace?" });
  await dialog.getByLabel("Workspace name").fill("Disposable workspace");
  await dialog.getByRole("button", { name: "Delete workspace" }).click();
  await expect(page.locator("[data-design=sidebar]")).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Delete this workspace?" })
  ).toHaveCount(0);
  await expect
    .poll(async () =>
      (
        await (await page.request.get("/api/auth/organization/list")).json()
      ).some((row: { id: string }) => row.id === workspace.id)
    )
    .toBe(false);
  await expect(page).not.toHaveURL(WORKSPACE_SETTINGS);
});
