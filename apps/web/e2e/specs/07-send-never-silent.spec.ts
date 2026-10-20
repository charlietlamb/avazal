import { expect, type Page, test } from "@playwright/test";
import { openTab, openThread, outboxRows, toasts } from "../support";

const VERDICT = "**/v1/mail/sending-health/verdict";

const rateLimitVerdicts = (page: Page) =>
  page.route(VERDICT, (route) =>
    route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({
        _tag: "RateLimited",
        message: "Gmail is rate limiting requests",
        retryAfterSeconds: 8,
      }),
    })
  );

test("a reply whose send check is rate limited says so instead of doing nothing", async ({
  page,
}) => {
  await rateLimitVerdicts(page);
  await openThread(page, "needs_reply", "Pilot contract redlines");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(toasts(page).filter({ hasText: "Gmail is busy" })).toBeVisible();
  expect(await outboxRows("Re: Pilot contract redlines")).toEqual([]);

  await expect(
    page.getByRole("button", { name: "Send", exact: true })
  ).toBeEnabled();
});

test("a compose whose send check is rate limited says so instead of doing nothing", async ({
  page,
}) => {
  const subject = `Busy ${Date.now()}`;
  await rateLimitVerdicts(page);
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill("sam@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(subject);
  await page.getByRole("textbox", { name: "Message" }).fill("Checking in.");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(toasts(page).filter({ hasText: "Gmail is busy" })).toBeVisible();
  expect(await outboxRows(subject)).toEqual([]);
});
