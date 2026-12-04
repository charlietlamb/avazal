import { expect, test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import { expectLoaded, shellOf } from "../loaded";

const UNSAFE_FILENAME = /[^a-z0-9]+/gi;
const screens = [
  "/w",
  "/w?tab=needs_reply",
  "/w?tab=updates",
  "/w?tab=other",
  "/w/calendar",
  "/w/chat",
  "/w/chat?tab=dms",
  "/w/chat?tab=all",
  "/w/chat?view=drafts",
  "/w/chat?view=drafts&box=scheduled",
  "/w/chat?view=drafts&box=sent",
  "/w/chat?view=later",
  "/w/chat?view=later&later=archived",
  "/w/chat?view=later&later=completed",
  "/w/chat?view=huddles",
  "/w/chat?view=directory",
  "/w/chat?view=directory&dir=channels",
  "/w/chat?view=directory&dir=groups",
  "/w/chat?view=directory&dir=external",
  "/w/chat?view=search&q=Northwind",
  "/w/chat?view=search&q=Northwind&type=people",
  "/w/chat?view=search&q=Northwind&type=files",
  "/w/chat?view=search&q=Northwind&type=channels",
  ...[
    "profile",
    "appearance",
    "mailboxes",
    "drafts",
    "scheduling",
    "members",
    "organization",
  ].map((name) => `/w/settings/${name}`),
];
test.use({ storageState: CHAT_STATE, video: "on" });
test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});
for (const theme of ["light", "dark"] as const) {
  for (const [index, path] of screens.entries()) {
    test(`${theme}: ${path}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await page.goto(path);
      await expectLoaded(page, shellOf(page, path));
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("[data-skeleton]")).toHaveCount(0);
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      await expect(page.locator("body")).not.toContainText(
        "Something went wrong"
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        ),
        `${path} overflows horizontally`
      ).toBe(true);
      await page.screenshot({
        path: test
          .info()
          .outputPath(`${index}-${path.replace(UNSAFE_FILENAME, "-")}.png`),
      });
      expect(errors).toEqual([]);
    });
  }
}
