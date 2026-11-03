import { expect, test } from "@playwright/test";
import {
  type Desktop,
  deepLink,
  launchDesktop,
  signInDesktop,
} from "../desktop";

const RETURN_URL = /\/desktop\/return\?next=/;

let desktop: Desktop;

test.beforeEach(async ({ browser }) => {
  desktop = await launchDesktop();
  await signInDesktop(desktop, browser);
});

test.afterEach(async () => {
  await desktop.app.close();
});

test("connecting Gmail runs in the browser with a ticket and returns to the app", async ({
  browser,
}) => {
  const { window, nextExternalUrl, openDeepLink } = desktop;
  await window.goto("app://avazal/settings/mailboxes");
  await window.getByRole("button", { name: "Connect Gmail" }).first().click();
  const linkUrl = await nextExternalUrl();
  expect(linkUrl).toContain("/api/auth/desktop/link?ticket=");

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(linkUrl, { waitUntil: "commit" });
  await page.waitForURL(RETURN_URL, { waitUntil: "commit" });
  const next = new URL(page.url()).searchParams.get("next") ?? "";
  expect(next).toBe("/settings/mailboxes");

  const replay = await page.request.get(linkUrl, { maxRedirects: 0 });
  expect(replay.status()).toBe(404);
  await context.close();

  await openDeepLink(deepLink(`open?path=${encodeURIComponent(next)}`));
  await expect(window).toHaveURL("app://avazal/settings/mailboxes");
});
