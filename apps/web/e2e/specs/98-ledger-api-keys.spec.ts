import { LEDGER_MCP_URL, LEDGER_REST_URL } from "@avazal/ledger/api/endpoints";
import {
  expect,
  type Locator,
  type Page,
  request,
  test,
} from "@playwright/test";
import { shoot } from "../oauth-shots";
import { sessionToken, signInWithTestOrg, stackQuery } from "../support";
import { grant, ledger, register } from "../two-issuers";

const LOADED = 60_000;
const SECRET = /^avl_\S+$/;
const KEY_NAME = `E2E key ${Date.now().toString(36)}`;
const VISIBLE_SHADOW = /\s(?:[1-9]|0\.\d)[\d.]*px/;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ mode: "serial" });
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

const signInWithNoAccess = async (page: Page) => {
  await signInWithTestOrg(page);
  const [{ userId }] = await stackQuery<{ userId: string }>(
    `select user_id as "userId" from session where token = $1`,
    [await sessionToken(page)]
  );
  await stackQuery(
    "update ledger.keys set revoked_at = now() where created_by = $1 and revoked_at is null",
    [userId]
  );
  await stackQuery("delete from ledger.oauth_consent where user_id = $1", [
    userId,
  ]);
};

const panelOf = (page: Page) =>
  page
    .getByRole("heading", { level: 1, name: "API keys", exact: true })
    .locator("..");

const sectionTitles = (page: Page) => page.locator("section > header > h2");

const shadowOf = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).boxShadow);

const navLink = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name, exact: true });

test("with no keys or apps the page is one line, Create key and the endpoints", async ({
  page,
}) => {
  await signInWithNoAccess(page);
  await page.goto("/settings/general");
  await navLink(page, "API keys").click({ timeout: LOADED });
  await expect(page.getByText("No keys yet")).toBeVisible({ timeout: LOADED });
  const panel = panelOf(page);
  await expect(panel.getByText("Sample data")).toHaveCount(0);
  await expect(page.getByPlaceholder("Search keys")).toHaveCount(0);
  await expect(sectionTitles(page)).toHaveText(["Endpoints"]);
  await expect(page.getByText("No connected apps")).toHaveCount(0);
  await expect(page.getByText(LEDGER_MCP_URL, { exact: true })).toBeVisible();
  await expect(page.getByText(LEDGER_REST_URL, { exact: true })).toBeVisible();
  await page.mouse.move(0, 0);
  await shoot(page, "api-keys-empty");
});

test("the active settings item has no focus ring after a click or from the keyboard", async ({
  page,
}) => {
  await signInWithTestOrg(page);
  await page.goto("/settings/members");
  const members = navLink(page, "Members");
  const apiKeys = navLink(page, "API keys");
  await members.waitFor({ timeout: LOADED });
  await apiKeys.click();
  await expect(apiKeys).toHaveAttribute("aria-current", "page");
  await expect(members).not.toHaveAttribute("aria-current", "page");
  await expect.poll(() => shadowOf(apiKeys)).not.toMatch(VISIBLE_SHADOW);
  const activeBackground = await apiKeys.evaluate(
    (link) => getComputedStyle(link).backgroundColor
  );
  await members.focus();
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(apiKeys).toBeFocused({ timeout: 100 });
  }).toPass({ timeout: 5000 });
  expect(await apiKeys.evaluate((link) => link.matches(":focus-visible"))).toBe(
    true
  );
  await expect.poll(() => shadowOf(apiKeys)).not.toMatch(VISIBLE_SHADOW);
  await navLink(page, "General").click();
  await expect(navLink(page, "General")).toHaveCSS(
    "background-color",
    activeBackground
  );
});

test("creates a key, uses it, lists it with a connected app, and revokes it", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signInWithNoAccess(page);
  const api = await request.newContext();
  await grant(page.request, ledger, await register(api, ledger));
  await api.dispose();
  await page.goto("/settings/api-keys");
  await expect(panelOf(page)).toBeVisible({ timeout: LOADED });

  await page.getByRole("button", { name: "Create key" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(KEY_NAME);
  await expect(
    dialog.getByRole("switch", { name: "Read events and chains" })
  ).toBeChecked();
  await dialog.getByRole("button", { name: "Create key" }).click();
  await expect(dialog.getByText("Key created")).toBeVisible({
    timeout: LOADED,
  });
  await dialog.getByRole("button", { name: "Copy key" }).click();
  const secret = await page.evaluate(() => navigator.clipboard.readText());
  expect(secret).toMatch(SECRET);
  expect(await readWith(secret)).toBe(200);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByText(KEY_NAME, { exact: true });
  await expect(row).toBeVisible();
  await expect(page.getByText(`E2E ${ledger.name} client`)).toBeVisible();
  await expect(sectionTitles(page)).toHaveText([
    "Keys",
    "Connected apps",
    "Endpoints",
  ]);
  const search = page.getByPlaceholder("Search keys");
  await search.fill("no such key");
  await expect(page.getByText("No keys match")).toBeVisible();
  await search.fill("");
  await page.mouse.move(0, 0);
  await shoot(page, "api-keys-populated");

  await page.getByRole("button", { name: `${KEY_NAME} actions` }).click();
  await page.getByRole("menuitem", { name: "Revoke key" }).click();
  await expect(row).toBeHidden({ timeout: LOADED });
  await expect(page.getByText("No keys yet")).toBeVisible();
  expect(await readWith(secret)).toBe(401);
});
