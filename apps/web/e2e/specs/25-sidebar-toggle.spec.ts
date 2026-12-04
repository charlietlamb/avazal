import { expect, type Page, test } from "@playwright/test";
import { openTab } from "../support";

const HYDRATED_MS = 1000;

const SPACES: readonly {
  readonly name: string;
  readonly open: (page: Page) => Promise<unknown>;
}[] = [
  { name: "chat", open: (page) => page.goto("/dev/chat?state=design") },
  { name: "mail", open: (page) => openTab(page, "updates") },
  { name: "calendar", open: (page) => page.goto("/w/calendar") },
];

const sidebar = (page: Page) =>
  page.locator('[data-slot="sidebar"][data-state]');

for (const space of SPACES) {
  test(`${space.name}: ⌘B collapses and expands the sidebar`, async ({
    page,
  }) => {
    await space.open(page);
    await expect(sidebar(page)).toHaveAttribute("data-state", "expanded");
    await expect(async () => {
      await page.keyboard.press("ControlOrMeta+b");
      await expect(sidebar(page)).toHaveAttribute("data-state", "collapsed", {
        timeout: HYDRATED_MS,
      });
    }).toPass();
    await page.keyboard.press("ControlOrMeta+b");
    await expect(sidebar(page)).toHaveAttribute("data-state", "expanded");
  });
}
