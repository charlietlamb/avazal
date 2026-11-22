import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";

const SIDEBAR = '[data-design="chat-sidebar"]';
const MUTED = /^Muted\s*\d+$/;
const MENTIONS_URL = /tab=mentions/;
const DIRECT_GROUP = /^Mentions & DMs\d+$/;
const TABS = ["Unread", "Mentions", "DMs", "Threads", "All"];

const open = async (page: Page, search: string, theme: "light" | "dark") => {
  await page.emulateMedia({ colorScheme: theme });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/dev/chat?${search}`);
  await expect(
    page.locator(SIDEBAR).getByRole("heading", { name: "Notifications" })
  ).toBeVisible();
};

const rowBoxes = (page: Page) =>
  page.locator(`${SIDEBAR} section li a`).evaluateAll((rows) =>
    rows.map((row) => {
      const box = row.getBoundingClientRect();
      return { height: box.height, left: box.left, width: box.width };
    })
  );

const headingHeights = (page: Page) =>
  page
    .locator(`${SIDEBAR} section > h2`)
    .evaluateAll((headings) =>
      headings.map((heading) => heading.getBoundingClientRect().height)
    );

for (const theme of ["light", "dark"] as const) {
  test(`tabs: readable labels that fit the sidebar · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=design", theme);
    const tabs = page
      .locator(SIDEBAR)
      .getByRole("navigation", { exact: true, name: "Notifications" });
    await expect(tabs.getByRole("link")).toHaveText(
      TABS.map((label) => new RegExp(`^${label}(, \\d+ new)?$`))
    );
    await expect(tabs.getByRole("link", { name: "Unread" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    const overflow = await tabs.evaluate(
      (element) => element.scrollWidth - element.clientWidth
    );
    expect(overflow).toBe(0);
    await page.screenshot({ path: info.outputPath(`items-${theme}.png`) });
    await tabs.getByRole("link", { name: "Mentions" }).click();
    await expect(page).toHaveURL(MENTIONS_URL);
  });

  test(`groups: plain counts, 28px rows, Muted folds · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=unread", theme);
    const sidebar = page.locator(SIDEBAR);
    await expect(sidebar.locator("section > h2").first()).toHaveText(
      DIRECT_GROUP
    );
    expect(new Set(await headingHeights(page))).toEqual(new Set([28]));
    expect(new Set((await rowBoxes(page)).map((row) => row.height))).toEqual(
      new Set([28])
    );
    const muted = sidebar.getByRole("button", { name: MUTED });
    await muted.scrollIntoViewIfNeeded();
    await expect(muted).toHaveAttribute("aria-expanded", "false");
    await expect(sidebar.getByRole("list", { name: "Muted" })).toHaveCount(0);
    await muted.click();
    await expect(muted).toHaveAttribute("aria-expanded", "true");
    const rows = sidebar.getByRole("list", { name: "Muted" }).getByRole("link");
    const count = Number((await muted.textContent())?.replace(/\D/g, ""));
    await expect(rows).toHaveCount(count);
    await muted.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`muted-${theme}.png`) });
    await muted.click();
    await expect(sidebar.getByRole("list", { name: "Muted" })).toHaveCount(0);
  });

  test(`empty: caught up in the sidebar and the pane · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=design&tab=dms", theme);
    await expect(page.locator("[data-activity-empty]")).toContainText(
      "No unread DMs"
    );
    await expect(
      page.getByRole("heading", { name: "You're all caught up" })
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`empty-${theme}.png`) });
  });

  test(`skeleton: placeholder rows match loaded row geometry · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=loading", theme);
    await expect(
      page.getByRole("status", { name: "Loading notifications" })
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`loading-${theme}.png`) });
    const placeholder = await rowBoxes(page);
    const placeholderHeadings = await headingHeights(page);
    await open(page, "state=design", theme);
    const loaded = await rowBoxes(page);
    expect(placeholder.length).toBeGreaterThan(0);
    expect(placeholder[0]).toEqual(loaded[0]);
    expect(new Set(placeholder.map((row) => row.height))).toEqual(
      new Set([28])
    );
    expect(placeholderHeadings).toEqual(await headingHeights(page));
  });
}
