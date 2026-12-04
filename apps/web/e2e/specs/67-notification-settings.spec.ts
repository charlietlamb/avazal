import { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import { expect, type Page, test } from "@playwright/test";
import { Schema } from "effect";
import { CHAT_STATE, openChat, prepareChat, sidebarLink } from "../chat";
import { expectHydrated } from "../hydration";

const NOTIFICATIONS_PATH = "/w/settings/notifications";
const PAGE_URL = /\/w\/settings\/notifications$/;
const SHOTS = process.env.NOTIF_SHOTS;
const THEMES = ["dark", "light"] as const;

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
  });
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const table = (page: Page) =>
  page.getByRole("table", { name: "Notifications" });
const box = (page: Page, name: string) =>
  table(page).getByRole("checkbox", { name, exact: true });

const openNotificationSettings = async (page: Page) => {
  await page.goto(NOTIFICATIONS_PATH);
  await expectHydrated(table(page));
};

const reloadNotifications = async (page: Page) => {
  await page.reload();
  await expect(page).toHaveURL(PAGE_URL);
  await expectHydrated(table(page));
};

const savedNotices = async (page: Page) => {
  const saved = await page.request.get("/v1/chat/preferences");
  return Schema.decodeUnknownSync(ChatPreferences)(await saved.json()).notices;
};

test("the Notifications table saves each tick and keeps it after a reload", async ({
  page,
}) => {
  await openNotificationSettings(page);
  await expect(
    page.getByRole("heading", { name: "Notifications", level: 1 })
  ).toBeVisible();
  for (const group of ["Slack", "Todos", "Avazal"]) {
    await expect(table(page).getByText(group, { exact: true })).toBeVisible();
  }
  await expect(box(page, "Direct messages · Desktop")).toBeChecked();
  await expect(
    box(page, "Anything else on my lists · In app")
  ).not.toBeChecked();
  await expect(box(page, "Reminders · With Slack open")).toHaveCount(0);

  await box(page, "Mentions · Desktop").click();
  await box(page, "Anything else on my lists · In app").click();
  await expect(box(page, "Mentions · Desktop")).not.toBeChecked();
  await expect(box(page, "Anything else on my lists · In app")).toBeChecked();

  await expect
    .poll(async () => {
      const notices = await savedNotices(page);
      return [notices.mention.desktop, notices.todoOther.inApp];
    })
    .toEqual([false, true]);

  await reloadNotifications(page);
  await expect(box(page, "Mentions · Desktop")).not.toBeChecked();
  await expect(box(page, "Anything else on my lists · In app")).toBeChecked();
  await expect(box(page, "Direct messages · Desktop")).toBeChecked();
});

test("urgent asks start on Desktop and In app with Slack DM off, and Slack DM saves only where it applies", async ({
  page,
}) => {
  await openNotificationSettings(page);
  await expect(box(page, "Urgent asks for me · Desktop")).toBeChecked();
  await expect(box(page, "Urgent asks for me · In app")).toBeChecked();
  await expect(box(page, "Urgent asks for me · Slack DM")).not.toBeChecked();
  await expect(
    box(page, "Agents needing me or finishing · Slack DM")
  ).toBeChecked();
  await expect(box(page, "Direct messages · Slack DM")).toHaveCount(0);
  await expect(box(page, "Urgent asks for me · With Slack open")).toHaveCount(
    0
  );

  await box(page, "Urgent asks for me · Slack DM").click();
  await expect
    .poll(async () => (await savedNotices(page)).urgent.slackDm)
    .toBe(true);

  await reloadNotifications(page);
  await expect(box(page, "Urgent asks for me · Slack DM")).toBeChecked();
  await box(page, "Urgent asks for me · Slack DM").click();
  await expect(box(page, "Urgent asks for me · Slack DM")).not.toBeChecked();
  await expect
    .poll(async () => (await savedNotices(page)).urgent.slackDm)
    .toBe(false);
});

test("the header bell opens Settings → Notifications", async ({ page }) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  await page
    .getByRole("link", { exact: true, name: "Notifications" })
    .last()
    .click();
  await expect(page).toHaveURL(PAGE_URL);
  await expectHydrated(table(page));
  await expect(box(page, "Direct messages · Desktop")).toBeVisible();
});

for (const theme of THEMES) {
  test(`screenshot: ${theme}`, async ({ page }) => {
    test.skip(SHOTS === undefined, "set NOTIF_SHOTS=<dir> to capture");
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await openNotificationSettings(page);
    await expect(box(page, "Direct messages · Desktop")).toBeVisible();
    await page.screenshot({
      fullPage: true,
      path: `${SHOTS}/settings-notifications-${theme}.png`,
    });
  });
}
