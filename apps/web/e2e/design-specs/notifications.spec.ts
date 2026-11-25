import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "../design-test";

const SIDEBAR = '[data-design="chat-sidebar"]';
const MUTED = /^Muted\s*\d+$/;
const MENTIONS_URL = /tab=mentions/;
const DIRECT_GROUP = /^Mentions & DMs\d+$/;
const TABS = ["Unread", "Mentions", "DMs", "Threads", "All"];
const SIDEBAR_WIDTH = 252;
const MIN_TAB_GAP = 10;
const NARROW_STRIP = 180;
const PANE_EMPTY = "[data-activity-pane-empty]";

const open = async (page: Page, search: string, theme: "light" | "dark") => {
  await page.emulateMedia({ colorScheme: theme });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/dev/chat?${search}`);
  await expect(
    page.locator(SIDEBAR).getByRole("heading", { name: "Notifications" })
  ).toBeVisible({ timeout: 20_000 });
};

const tabBoxes = (tabs: Locator) =>
  tabs.evaluate((strip) => {
    const bounds = strip.getBoundingClientRect();
    return {
      right: bounds.right,
      tabs: [...strip.querySelectorAll("a")].map((tab) => {
        const box = tab.getBoundingClientRect();
        const label = tab.querySelector("span")?.getBoundingClientRect();
        return {
          left: box.left,
          right: box.right,
          labelRight: label?.right ?? 0,
          labelWidth: label?.width ?? 0,
          labelScroll: tab.querySelector("span")?.scrollWidth ?? 0,
        };
      }),
    };
  });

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
    for (const label of TABS) {
      await expect(
        tabs.getByRole("link", { name: label }).getByText(label, {
          exact: true,
        })
      ).toBeVisible();
    }
    expect(
      await page
        .locator(SIDEBAR)
        .evaluate((sidebar) => sidebar.getBoundingClientRect().width)
    ).toBe(SIDEBAR_WIDTH);
    const strip = await tabBoxes(tabs);
    for (const [index, tab] of strip.tabs.entries()) {
      expect(tab.labelScroll).toBeLessThanOrEqual(Math.ceil(tab.labelWidth));
      expect(tab.labelRight).toBeLessThanOrEqual(strip.right);
      const next = strip.tabs[index + 1];
      if (next !== undefined) {
        expect(next.left - tab.right).toBeGreaterThanOrEqual(MIN_TAB_GAP);
      }
    }
    await page.screenshot({ path: info.outputPath(`items-${theme}.png`) });
    await tabs.getByRole("link", { name: "Mentions" }).click();
    await expect(page).toHaveURL(MENTIONS_URL);
  });

  test(`tabs: a narrow strip scrolls with an edge fade · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=design", theme);
    const tabs = page
      .locator(SIDEBAR)
      .getByRole("navigation", { exact: true, name: "Notifications" });
    await tabs.evaluate((strip, width) => {
      strip.style.width = `${width}px`;
    }, NARROW_STRIP);
    const narrow = await tabs.evaluate((strip) => ({
      animation: getComputedStyle(strip).animationName,
      overflow: strip.scrollWidth - strip.clientWidth,
    }));
    expect(narrow.animation).toBe("scroll-fade-x");
    expect(narrow.overflow).toBeGreaterThan(0);
    for (const tab of (await tabBoxes(tabs)).tabs) {
      expect(tab.labelScroll).toBeLessThanOrEqual(Math.ceil(tab.labelWidth));
    }
    await tabs.getByRole("link", { name: "All" }).focus();
    const strip = await tabBoxes(tabs);
    expect(strip.tabs.at(-1)?.labelRight).toBeLessThanOrEqual(strip.right);
    await page.screenshot({ path: info.outputPath(`narrow-${theme}.png`) });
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

  test(`caught up: only muted left, pane empty centred · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "state=muted", theme);
    const sidebar = page.locator(SIDEBAR);
    await expect(sidebar.locator("[data-activity-empty]")).toHaveText(
      "Nothing unread"
    );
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
    await muted.click();
    await expect(
      sidebar.getByRole("list", { name: "Muted" }).getByRole("link")
    ).not.toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`muted-open-${theme}.png`),
    });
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
