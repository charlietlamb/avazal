import { expect, type Page, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const SECRET = /^avl_\S+$/;
const KEY_NAME = `E2E key ${Date.now().toString(36)}`;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const readWith = (secret: string) =>
  fetch(`${process.env.LEDGER_API_URL}/v1/members.list`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secret}`,
      "content-type": "application/json",
    },
    body: "{}",
  }).then((response) => response.status);

const shoot = (page: Page, path: string) =>
  page.screenshot({ animations: "disabled", path });

test("creates a key, uses it against the ledger API and revokes it", async ({
  context,
  page,
}, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signInWithTestOrg(page);
  await page.goto("/settings/api-keys");
  const panel = page
    .getByRole("heading", { level: 1, name: "API keys", exact: true })
    .locator("..");
  await expect(panel).toBeVisible({ timeout: LOADED });
  await expect(panel.getByText("Sample data")).toHaveCount(0);
  await expect(
    page.getByText("https://api.avazal.com/ledger/mcp")
  ).toBeVisible();
  await expect(
    page.getByText("https://api.avazal.com/ledger/v1")
  ).toBeVisible();
  await shoot(page, info.outputPath("api-keys-list.png"));

  await page.getByRole("button", { name: "Create key" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(KEY_NAME);
  await expect(
    dialog.getByRole("switch", { name: "Read events and chains" })
  ).toBeChecked();
  await shoot(page, info.outputPath("api-keys-create.png"));
  await dialog.getByRole("button", { name: "Create key" }).click();

  await expect(dialog.getByText("Key created")).toBeVisible({
    timeout: LOADED,
  });
  await dialog.getByRole("button", { name: "Copy key" }).click();
  const secret = await page.evaluate(() => navigator.clipboard.readText());
  expect(secret).toMatch(SECRET);
  await shoot(page, info.outputPath("api-keys-revealed.png"));
  expect(await readWith(secret)).toBe(200);

  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
  const row = page.getByText(KEY_NAME, { exact: true });
  await expect(row).toBeVisible();
  await page.getByRole("button", { name: `${KEY_NAME} actions` }).click();
  const revoke = page.getByRole("menuitem", { name: "Revoke key" });
  await expect(revoke).toBeVisible();
  await shoot(page, info.outputPath("api-keys-revoke.png"));
  await revoke.click();
  await expect(row).toBeHidden({ timeout: LOADED });
  await shoot(page, info.outputPath("api-keys-revoked.png"));
  expect(await readWith(secret)).toBe(401);
});
