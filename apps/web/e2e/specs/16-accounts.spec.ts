import { expect, type Page, test } from "@playwright/test";

const SELECT_ACCOUNT = /prompt=select_account/;
const GOOGLE_AUTHORIZE = /^https:\/\/accounts\.google\.com\//;
const OWNER = { name: "Charlie Lamb", email: "charlie@avazal.test" };

const userButton = (page: Page, name: string) =>
  page
    .locator("[data-sidebar=sidebar]")
    .getByRole("button")
    .filter({ hasText: name });

const openAccounts = async (page: Page, name: string) => {
  await userButton(page, name).click();
  const menu = page.getByRole("menu");
  await menu.getByRole("menuitem", { name: "Accounts", exact: true }).click();
  return page.getByRole("menu").last();
};

test("A second account is added, switched to, switched back and signed out alone", async ({
  page,
}) => {
  const second = {
    name: "Riley Second",
    email: `second.${Date.now()}@personal.example`,
  };
  const listed = page.waitForResponse("**/api/auth/get-session");
  await page.goto("/inbox");
  await listed;
  await expect(userButton(page, OWNER.name)).toBeVisible();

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
  const accounts = await openAccounts(page, second.name);
  await expect(accounts.getByText(OWNER.email)).toBeVisible();
  await expect(accounts.getByText(second.email)).toBeVisible();
  await expect(
    accounts.getByRole("menuitem").filter({ hasText: second.email })
  ).toContainText(second.name);

  await accounts.getByRole("menuitem").filter({ hasText: OWNER.email }).click();
  await expect(userButton(page, OWNER.name)).toBeVisible();
  await expect(page.locator("[data-thread]").first()).toBeVisible();

  const back = await openAccounts(page, OWNER.name);
  await back.getByRole("menuitem").filter({ hasText: second.email }).click();
  await expect(userButton(page, second.name)).toBeVisible();
  await expect(page.locator("[data-thread]")).toHaveCount(0);

  await userButton(page, second.name).click();
  await expect(
    page.getByRole("menuitem", { name: "Sign out of all accounts" })
  ).toBeVisible();
  await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
  await expect(userButton(page, OWNER.name)).toBeVisible();
  const remaining = await openAccounts(page, OWNER.name);
  await expect(remaining.getByText(second.email)).toHaveCount(0);
});

test("Add account asks Google which account to use", async ({ page }) => {
  await page.goto("/inbox");
  await page.route(GOOGLE_AUTHORIZE, (route) =>
    route.fulfill({ body: "google", contentType: "text/plain" })
  );
  const accounts = await openAccounts(page, OWNER.name);
  await accounts.getByRole("menuitem", { name: "Add account" }).click();
  await page.waitForURL(GOOGLE_AUTHORIZE);
  expect(page.url()).toMatch(SELECT_ACCOUNT);
});
