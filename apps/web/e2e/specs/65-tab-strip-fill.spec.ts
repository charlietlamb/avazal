import { expect, type Page, test } from "@playwright/test";

const SHOTS = process.env.E2E_SHOT_DIR;
const COUNTS = [1, 3, 8, 20] as const;
const WIDTHS = [1024, 1680] as const;
const TAB_MIN_WIDTH = 104;
const TAB_MAX_WIDTH = 192;
const TAB_GAP = 4;
const SLACK = 2;

interface Box {
  readonly left: number;
  readonly right: number;
}

interface Strip {
  readonly activeClose: boolean;
  readonly end: number;
  readonly items: readonly Box[];
  readonly overflow: boolean;
  readonly tabs: readonly Box[];
  readonly total: number;
}

const strip = (page: Page): Promise<Strip> =>
  page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Open tabs"]');
    if (nav === null) {
      throw new Error("no tab strip");
    }
    const box = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right };
    };
    const lis = [...nav.querySelectorAll("li")];
    const tabs = lis.filter((li) => !li.hidden);
    const others = [...nav.children].filter((child) => child.tagName !== "UL");
    const header = nav.closest("header") ?? nav;
    const bar = header.getBoundingClientRect();
    const controls = [...(nav.nextElementSibling?.children ?? [])].filter(
      (control) => control.getBoundingClientRect().width > 0
    );
    return {
      activeClose: tabs.some(
        (li) =>
          (li.querySelector("[data-tab-close]")?.getBoundingClientRect()
            .width ?? 0) > 0
      ),
      end: Math.min(
        ...controls.map((control) => control.getBoundingClientRect().left),
        bar.right - Number.parseFloat(getComputedStyle(header).paddingRight)
      ),
      items: [...tabs, ...others].map(box),
      overflow: nav.querySelector("[data-design=tab-overflow]") !== null,
      tabs: tabs.map(box),
      total: lis.length,
    };
  });

const openTabs = async (page: Page, count: number) => {
  const close = page.locator(
    'nav[aria-label="Open tabs"] [data-tab-close]:visible'
  );
  while ((await strip(page)).total > count) {
    await close.first().click();
  }
  while ((await strip(page)).total < count) {
    await page.locator("[data-tab-new]").click();
  }
  await page.mouse.move(0, 400);
  await expect.poll(async () => (await strip(page)).total).toBe(count);
};

const expectFilled = (layout: Strip) => {
  const widths = layout.tabs.map((tab) => tab.right - tab.left);
  for (const width of widths) {
    expect(width, "a tab is wider than its max").toBeLessThanOrEqual(
      TAB_MAX_WIDTH + 0.5
    );
    expect(width, "a tab is narrower than its min").toBeGreaterThanOrEqual(
      TAB_MIN_WIDTH - 0.5
    );
  }
  expect(
    Math.max(...widths) - Math.min(...widths),
    "tabs shrink unevenly"
  ).toBeLessThanOrEqual(1);
  const items = layout.items.toSorted((a, b) => a.left - b.left);
  for (const [index, item] of items.entries()) {
    const next = items[index + 1];
    if (next) {
      expect(item.right, "strip items overlap").toBeLessThanOrEqual(
        next.left + 0.5
      );
    }
  }
  const last = Math.max(...items.map((item) => item.right));
  expect(last, "the strip runs into the controls").toBeLessThanOrEqual(
    layout.end + 0.5
  );
  const atMax = widths.every((width) => width >= TAB_MAX_WIDTH - 0.5);
  if (layout.overflow || !atMax) {
    expect(
      layout.end - last,
      "a dead gap before the trailing controls"
    ).toBeLessThanOrEqual(TAB_GAP + SLACK);
  }
  expect(
    layout.activeClose || layout.tabs.length === 1,
    "the active tab lost its close button"
  ).toBe(true);
};

for (const width of WIDTHS) {
  for (const sidebar of ["open", "collapsed"] as const) {
    test(`tabs fill the strip at ${width}px with the sidebar ${sidebar}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/w/chat");
      await expect(
        page.getByRole("navigation", { name: "Open tabs" })
      ).toBeVisible();
      if (sidebar === "collapsed") {
        await page
          .getByRole("button", { name: "Toggle sidebar" })
          .first()
          .click();
      }
      for (const count of COUNTS) {
        await test.step(`${count} tabs`, async () => {
          await openTabs(page, count);
          const layout = await strip(page);
          expectFilled(layout);
          if (count === 20) {
            expect(layout.overflow, "20 tabs should overflow").toBe(true);
          }
        });
      }
    });
  }
}

for (const scheme of ["dark", "light"] as const) {
  test(`tab strip screenshots in ${scheme}`, async ({ browser }) => {
    test.skip(!SHOTS, "set E2E_SHOT_DIR to capture screenshots");
    const context = await browser.newContext({
      colorScheme: scheme,
      viewport: { width: 1440, height: 900 },
      ...(scheme === "dark"
        ? {
            recordVideo: {
              dir: `${SHOTS}/video`,
              size: { width: 1440, height: 900 },
            },
          }
        : {}),
    });
    const page = await context.newPage();
    await page.goto("/w/chat");
    await expect(
      page.getByRole("navigation", { name: "Open tabs" })
    ).toBeVisible();
    for (const count of COUNTS.slice(1)) {
      for (let total = (await strip(page)).total; total < count; total++) {
        await page.locator("[data-tab-new]").click();
        await page.waitForTimeout(scheme === "dark" ? 350 : 0);
      }
      await openTabs(page, count);
      expectFilled(await strip(page));
      await page.screenshot({
        clip: { x: 0, y: 0, width: 1440, height: 120 },
        path: `${SHOTS}/tabs-${scheme}-${count}.png`,
      });
    }
    await context.close();
  });
}
