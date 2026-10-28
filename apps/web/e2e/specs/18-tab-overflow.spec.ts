import { expect, type Page, test } from "@playwright/test";

const WIDTHS = [960, 1024, 1280, 1440, 1600, 1760, 1920] as const;
const LIST = "/dev/mail?state=design&scene=many-tabs";
const THREAD = `${LIST}&thread=thr_design_maya`;

interface Box {
  readonly height: number;
  readonly left: number;
  readonly right: number;
}

const CONTROL_HEIGHT = 32;

interface BarLayout {
  readonly activeShown: boolean;
  readonly controls: readonly Box[];
  readonly hidden: boolean;
  readonly more: boolean;
  readonly shown: readonly Box[];
  readonly tabs: readonly Box[];
}

const TAB_MIN_WIDTH = 104;

const barLayout = (page: Page): Promise<BarLayout> =>
  page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Open tabs"]');
    const end = nav?.nextElementSibling;
    const box = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, height: rect.height };
    };
    const items = [...(nav?.querySelectorAll("li") ?? [])];
    const shown = items.filter((item) => !item.hidden);
    const active = nav?.querySelector("[aria-current=page]") ?? null;
    const tabs = [...(nav?.children ?? [])].filter(
      (element) => element.getBoundingClientRect().width > 0
    );
    const controls = [...(end?.children ?? [])].filter(
      (element) => element.getBoundingClientRect().width > 0
    );
    return {
      tabs: tabs.map(box),
      shown: shown.map(box),
      controls: controls.map(box),
      more: nav?.querySelector("[data-design=tab-overflow]") !== null,
      hidden: shown.length < items.length,
      activeShown: active === null || !(active.closest("li")?.hidden ?? false),
    };
  });

const expectNoOverlap = (layout: BarLayout) => {
  const tabsEnd = Math.max(...layout.tabs.map((tab) => tab.right));
  const controlsStart = Math.min(...layout.controls.map((c) => c.left));
  expect(tabsEnd, "tabs run into the controls").toBeLessThanOrEqual(
    controlsStart + 0.5
  );
  for (const [index, control] of layout.controls.entries()) {
    expect(control.height, "a control wrapped").toBeLessThanOrEqual(
      CONTROL_HEIGHT
    );
    const next = layout.controls[index + 1];
    if (next) {
      expect(control.right, "controls overlap").toBeLessThanOrEqual(
        next.left + 0.5
      );
    }
  }
  expect(layout.more, "hidden tabs need the more chip").toBe(layout.hidden);
  expect(layout.activeShown, "the active tab is hidden").toBe(true);
  for (const tab of layout.shown.length > 1 ? layout.shown : []) {
    expect(
      tab.right - tab.left,
      "a tab is squeezed below its minimum width"
    ).toBeGreaterThanOrEqual(TAB_MIN_WIDTH - 0.5);
  }
};

for (const width of WIDTHS) {
  for (const sidebar of ["open", "collapsed"] as const) {
    for (const [name, url] of [
      ["list", LIST],
      ["thread", THREAD],
    ] as const) {
      test(`${name} at ${width}px with the sidebar ${sidebar} keeps tabs clear of the controls`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(url);
        await expect(
          page.locator('nav[aria-label="Open tabs"] li:not([hidden])').first()
        ).toBeVisible();
        if (sidebar === "collapsed") {
          await page.keyboard.press("ControlOrMeta+b");
        }
        await page.waitForTimeout(300);
        const layout = await barLayout(page);
        expectNoOverlap(layout);
        expect(
          Math.max(...layout.controls.map((control) => control.right))
        ).toBeLessThanOrEqual(width);
      });
    }
  }
}
