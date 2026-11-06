import { expect, type Page, test } from "@playwright/test";

const SELECT_ACCOUNT = /prompt=select_account/;
const GOOGLE_AUTHORIZE = /^https:\/\/accounts\.google\.com\//;
const OWNER = { name: "Charlie Lamb", email: "charlie@avazal.test" };

const currentAccount = (page: Page, email: string) =>
  page.locator("[data-design=account-title]").filter({ hasText: email });

const accountMenu = (page: Page) => page.locator("[data-design=user]");

const SIGN_OUT = /^Sign out [^ ]+@/;

const SWITCHES_TIMEOUT_MS = 120_000;

const openMenu = async (page: Page) => {
  const signOut = page.getByRole("menuitem", { name: SIGN_OUT });
  await expect(async () => {
    if (!(await signOut.isVisible())) {
      await accountMenu(page).click();
    }
    await expect(signOut).toBeVisible({ timeout: 1000 });
  }).toPass();
};

const openAccounts = async (page: Page) => {
  await openMenu(page);
  await page
    .getByRole("menu")
    .getByRole("menuitem", { name: "Switch account", exact: true })
    .click();
  return page.getByRole("menu").last();
};

test("A second account is added, switched to, switched back and signed out alone", async ({
  page,
}) => {
  test.setTimeout(SWITCHES_TIMEOUT_MS);
  const second = {
    name: "Riley Second",
    email: `second.${Date.now()}@personal.example`,
  };
  const listed = page.waitForResponse("**/api/auth/get-session");
  await page.goto("/inbox");
  await listed;
  await expect(currentAccount(page, OWNER.email)).toBeVisible();

  const signedUp = await page.evaluate(
    (account) =>
      fetch("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(account),
      }).then((response) => response.status),
    { ...second, password: "correct-horse-battery-staple" }
  );
  expect(signedUp).toBe(200);

  await page.goto("/inbox");
  const accounts = await openAccounts(page);
  await expect(accounts.getByText(OWNER.email)).toBeVisible();
  await expect(accounts.getByText(second.email)).toBeVisible();
  await expect(
    accounts.getByRole("menuitem", { name: "Sign out of all accounts" })
  ).toBeVisible();

  await accounts.getByRole("menuitem").filter({ hasText: OWNER.email }).click();
  await expect(currentAccount(page, OWNER.email)).toBeVisible();
  await expect(page.locator("[data-thread]").first()).toBeVisible();

  const back = await openAccounts(page);
  await back.getByRole("menuitem").filter({ hasText: second.email }).click();
  await expect(currentAccount(page, second.email)).toBeVisible();
  await expect(page.locator("[data-thread]")).toHaveCount(0);

  await openMenu(page);
  await page.getByRole("menuitem", { name: SIGN_OUT }).click();
  await expect(currentAccount(page, OWNER.email)).toBeVisible();
  const remaining = await openAccounts(page);
  await expect(remaining.getByText(second.email)).toHaveCount(0);
});

test("Add account asks Google which account to use", async ({ page }) => {
  await page.goto("/inbox");
  await page.route(GOOGLE_AUTHORIZE, (route) =>
    route.fulfill({ body: "google", contentType: "text/plain" })
  );
  const accounts = await openAccounts(page);
  await accounts.getByRole("menuitem", { name: "Add account" }).click();
  await page.waitForURL(GOOGLE_AUTHORIZE);
  expect(page.url()).toMatch(SELECT_ACCOUNT);
});
