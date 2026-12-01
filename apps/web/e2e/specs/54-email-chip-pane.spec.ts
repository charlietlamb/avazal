import { expect, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import { openThread } from "../support";

const SUBJECT = "Pilot contract redlines";
const MAIL_THREAD_ID = /^mthr_/;

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 900 } });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test("an email linked in chat opens in a new pane beside the channel", async ({
  page,
}, info) => {
  await openThread(page, "needs_reply", SUBJECT);
  const threadId = new URL(page.url()).searchParams.get("thread");
  expect(threadId).toMatch(MAIL_THREAD_ID);

  await openChat(page);
  await sidebarLink(page, "design").click();
  const text = `Linked email ${Date.now()}`;
  const box = composer(page, "Message #design");
  await box.click();
  await box.pressSequentially(`${text} https://www.avazal.com/o/${threadId}`);
  await box.press("Enter");
  const chip = message(page, text).locator('a[data-object="MailThread"]');
  await expect(chip).toContainText(SUBJECT);

  await chip.click();
  const pane = page.locator('[data-pane-card]:not([data-pane-card="main"])');
  await expect(pane).toHaveCount(1);
  await expect(pane.locator("[data-subject]")).toContainText(SUBJECT);
  await expect(page.locator("[data-object-pane]")).toHaveCount(0);
  await expect(message(page, text)).toBeVisible();
  await page.screenshot({ path: info.outputPath("email-pane.png") });
});
