import { expect, test } from "@playwright/test";
import { chatSidebar } from "../chat";
import { skipOnboarding } from "../support";

const HOME_COMPOSER = "Message #design";
const LOADED = 45_000;

test.use({ storageState: { cookies: [], origins: [] } });

test("fresh web sign-in opens the Slack home channel without mounting Ledger", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await page.route("**/v1/chat/preferences", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), homeChannel: "#design" },
    });
  });
  await skipOnboarding(page);
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('nav[aria-label="Dashboard"]')) {
        document.documentElement.dataset.ledgerMounted = "true";
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/");
  const response = await page.request.post("/api/dev/sign-in");
  expect(response.ok()).toBe(true);
  const { redirectTo } = await response.json();
  expect(redirectTo).toBe("/");
  await page.goto(redirectTo);
  await expect(page).toHaveURL(
    (url) => url.pathname === "/w/chat" && url.searchParams.has("conversation"),
    { timeout: LOADED }
  );
  await expect(chatSidebar(page)).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: HOME_COMPOSER, exact: true })
  ).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-ledger-mounted");
  await page.screenshot({ path: info.outputPath("slack-entry.png") });

  await page.goto("/");
  await expect(
    page.getByRole("textbox", { name: HOME_COMPOSER, exact: true })
  ).toBeVisible({ timeout: LOADED });
  await expect(page.locator("html")).not.toHaveAttribute("data-ledger-mounted");

  await page.goto("/inbox?open=ask_old#ask");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/w/chat" &&
      !url.searchParams.has("open") &&
      url.hash === "#ask",
    { timeout: LOADED }
  );
  await expect(
    page.getByRole("textbox", { name: HOME_COMPOSER, exact: true })
  ).toBeVisible({ timeout: LOADED });
  await expect(page.locator("html")).not.toHaveAttribute("data-ledger-mounted");
  await page.goto("/w");
  await expect(page).toHaveURL((url) => url.pathname === "/w");
  await expect(page.locator("[data-thread]").first()).toBeVisible({
    timeout: LOADED,
  });
});
