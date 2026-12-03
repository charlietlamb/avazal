import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";

const SIDEBAR = '[data-design="chat-sidebar"]';
const MUTED = /^Muted\s*\d+$/;
const ALL_URL = /tab=all/;
const TRAILING_COUNT = /\d+$/;
const GROUP_ORDER = [
  "Mentions",
  "Direct messages",
  "Threads",
  "Channels",
  "External connections",
  "Apps",
  "Muted",
];
const SIDEBAR_WIDTH = 252;
const BADGED_CONVERSATIONS = [
  ["chcv_c0design", "1"],
  ["chcv_d0maya", "3"],
  ["chcv_g0mayadanielpriya", "2"],
] as const;
const PANE_EMPTY = "[data-activity-pane-empty]";

const open = async (page: Page, search: string, theme: "light" | "dark") => {
  await page.emulateMedia({ colorScheme: theme });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/dev/chat?${search}`);
  await expect(
    page.locator(SIDEBAR).getByRole("heading", { name: "Notifications" })
  ).toBeVisible({ timeout: 20_000 });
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

const groupLabels = (page: Page) =>
  page
    .locator(`${SIDEBAR} section[data-group]`)
    .evaluateAll((groups) =>
      groups.map((group) => group.querySelector("h2")?.textContent ?? "")
    );

for (const theme of ["light", "dark"] as const) {
  test(`muted messages retain only Slack's numbered badges · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=muted-badges&conversation=chcv_c0general");
    const sidebar = page.locator(SIDEBAR);
    const general = sidebar.locator('a[href*="conversation=chcv_c0general"]');
    await expect(general).toBeVisible({ timeout: 20_000 });
    for (const [id, count] of BADGED_CONVERSATIONS) {
      const row = sidebar.locator(`a[href*="conversation=${id}"]`);
      await expect(row.locator("[data-unread-badge]")).toHaveText(count);
      await expect(row).toHaveCSS("height", "28px");
    }
    await expect(general.locator("[data-unread-badge]")).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`muted-badges-${theme}.png`),
    });

    await open(page, "state=muted-badges&tab=unread", theme);
    for (const [id, count] of BADGED_CONVERSATIONS) {
      const row = sidebar.locator(`a[href*="open=${id}"]`);
      await expect(row.locator("[data-unread-badge]")).toHaveText(count);
    }
    await expect(sidebar.locator('a[href*="open=chcv_c0general"]')).toHaveCount(
      0
    );
    await page.screenshot({
      path: info.outputPath(`muted-activity-badges-${theme}.png`),
    });
  });

  test(`one list: no tabs, groups in priority order · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=design", theme);
    const sidebar = page.locator(SIDEBAR);
    await expect(sidebar.getByRole("tab")).toHaveCount(0);
    await expect(
      sidebar.getByRole("navigation", { exact: true, name: "Notifications" })
    ).toBeVisible();
    const labels = (await groupLabels(page)).map((label) =>
      label.replace(TRAILING_COUNT, "").trim()
    );
    expect(labels.length).toBeGreaterThan(2);
    const ranks = labels.map((label) => GROUP_ORDER.indexOf(label));
    expect(ranks.every((rank) => rank >= 0)).toBe(true);
    expect(ranks).toEqual(ranks.toSorted((a, b) => a - b));
    expect(labels).toContain("Threads");
    expect(
      await sidebar.evaluate((node) => node.getBoundingClientRect().width)
    ).toBe(SIDEBAR_WIDTH);
    await page.screenshot({ path: info.outputPath(`list-${theme}.png`) });
  });

  test(`filter: unread, DMs or everything from the head · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=design", theme);
    const sidebar = page.locator(SIDEBAR);
    const filter = sidebar.getByRole("button", { name: "Show unread" });
    await filter.click();
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Unread",
      "Direct messages",
      "All conversations",
    ]);
    await page.screenshot({ path: info.outputPath(`filter-${theme}.png`) });
    await menu.getByRole("menuitem", { name: "All conversations" }).click();
    await expect(page).toHaveURL(ALL_URL);
    await expect(
      sidebar.getByRole("button", { name: "Show all conversations" })
    ).toBeVisible();
    await expect(sidebar.getByRole("list", { name: "Threads" })).toBeVisible();
  });

  test(`groups: 28px rows, Muted folds · ${theme}`, async ({ page }, info) => {
    await open(page, "state=unread", theme);
    const sidebar = page.locator(SIDEBAR);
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

  test(`caught up: nothing unread above muted, pane empty centred · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=muted", theme);
    const sidebar = page.locator(SIDEBAR);
    await expect(sidebar.locator("[data-activity-empty]")).toHaveText(
      "Nothing unread"
    );
    await expect(sidebar.locator("a[data-active]")).toHaveCount(0);
    const muted = sidebar.getByRole("button", { name: MUTED });
    await expect(muted).toHaveAttribute("aria-expanded", "false");
    const pane = page.locator(PANE_EMPTY);
    await expect(
      pane.getByRole("heading", { name: "You're all caught up" })
    ).toBeVisible();
    const art = pane.locator('svg[data-art="bell"]');
    await expect(art).toBeVisible();
    expect(await art.evaluate((svg) => svg.getBoundingClientRect().width)).toBe(
      132
    );
    const offset = await pane.evaluate((element) => {
      const panel = element.parentElement?.getBoundingClientRect();
      const art = element.querySelector("svg")?.getBoundingClientRect();
      const text = element.querySelector("p")?.getBoundingClientRect();
      if (panel === undefined || art === undefined || text === undefined) {
        return { x: Number.POSITIVE_INFINITY, y: Number.POSITIVE_INFINITY };
      }
      return {
        x: Math.abs(art.left + art.width / 2 - (panel.left + panel.width / 2)),
        y: Math.abs(
          (art.top + text.bottom) / 2 - (panel.top + panel.height / 2)
        ),
      };
    });
    expect(offset.x).toBeLessThan(1);
    expect(offset.y).toBeLessThan(20);
    await page.screenshot({ path: info.outputPath(`caught-up-${theme}.png`) });
  });

  test(`selected: the pane shows the open conversation · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=design", theme);
    const active = page.locator(`${SIDEBAR} section li a[data-active]`);
    await expect(active).toHaveCount(1);
    await expect(page.locator(PANE_EMPTY)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Mark read" }).first()
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`selected-${theme}.png`) });
  });

  test(`thread: opening one docks it beside its conversation · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=design", theme);
    const threads = page
      .locator(SIDEBAR)
      .getByRole("list", { name: "Threads" })
      .getByRole("link");
    await threads.first().click();
    await expect(threads.first()).toHaveAttribute("data-active", "");
    await expect(
      page.locator(`${SIDEBAR} section li a[data-active]`)
    ).toHaveCount(1);
    await expect(page.getByText("Thread", { exact: true })).toHaveCount(1);
    await page.screenshot({ path: info.outputPath(`thread-${theme}.png`) });
  });

  test(`skeleton: placeholder rows match loaded row geometry · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=loading", theme);
    await expect(
      page.getByRole("status", { name: "Loading notifications" })
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`loading-${theme}.png`),
      style: 'nav[aria-label="Preview states"] { display: none }',
    });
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
