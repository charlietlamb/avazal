import { expect, type Page, test } from "@playwright/test";
import {
  openTab,
  openThread,
  outboxRows,
  sendButton,
  toasts,
} from "../support";

const REPLY = "**/v1/mail/threads/*/reply";
const COMPOSE_SEND = "**/v1/mail/compose/*/send";

const rateLimit = (page: Page, url: string) =>
  page.route(url, (route) =>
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

test("a reply whose send is rate limited says so instead of doing nothing", async ({
  page,
}) => {
  await rateLimit(page, REPLY);
  await openThread(page, "needs_reply", "Pilot contract redlines");
  await sendButton(page).click();

  await expect(toasts(page).filter({ hasText: "Gmail is busy" })).toBeVisible();
  expect(await outboxRows("Re: Pilot contract redlines")).toEqual([]);

  await expect(sendButton(page)).toBeEnabled();
});

test("a compose whose send is rate limited says so instead of doing nothing", async ({
  page,
}) => {
  const subject = `Busy ${Date.now()}`;
  await rateLimit(page, COMPOSE_SEND);
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill("sam@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("Add a subject").fill(subject);
  await page.getByRole("textbox", { name: "Message" }).fill("Checking in.");
  await sendButton(page).click();

  await expect(toasts(page).filter({ hasText: "Gmail is busy" })).toBeVisible();
  expect(await outboxRows(subject)).toEqual([]);
});
