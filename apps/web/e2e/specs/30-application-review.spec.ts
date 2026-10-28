import { expect, test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";

const UNSAFE_FILENAME = /[^a-z0-9]+/gi;
const screens = [
  "/",
  "/?tab=needs_reply",
  "/?tab=waiting",
  "/?tab=updates",
  "/?tab=other",
  "/calendar",
  "/chat",
  "/chat?tab=dms",
  "/chat?tab=mentions",
  "/chat?tab=threads",
  "/chat?view=threads",
  "/chat?view=drafts",
  "/chat?view=drafts&box=scheduled",
  "/chat?view=drafts&box=sent",
  "/chat?view=later",
  "/chat?view=later&later=archived",
  "/chat?view=later&later=completed",
  "/chat?view=huddles",
  "/chat?view=directory",
  "/chat?view=directory&dir=channels",
  "/chat?view=directory&dir=groups",
  "/chat?view=directory&dir=external",
  "/chat?view=search&q=Northwind",
  "/chat?view=search&q=Northwind&type=people",
  "/chat?view=search&q=Northwind&type=files",
  "/chat?view=search&q=Northwind&type=channels",
  ...[
    "profile",
    "appearance",
    "mailboxes",
    "senders",
    "drafts",
    "labels",
    "scheduling",
    "sending-health",
    "members",
    "organization",
    "billing",
  ].map((name) => `/settings/${name}`),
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
      await expect(
        page.locator(
          path.startsWith("/settings")
            ? 'nav[aria-label="Settings"]'
            : '[data-design="tab-bar"]'
        )
      ).toBeVisible();
      await expect(page.locator("[data-skeleton]")).toHaveCount(0);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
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
