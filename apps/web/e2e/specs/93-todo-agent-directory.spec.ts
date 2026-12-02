import { expect, type Page, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const SHEET = "/dev/todo-sheet?board=agent-field";
const ROW = '[data-design="todo-row"]';
const CELL = '[data-cell*=":avz:"]';
const CAPY = '[role="menu"] [role="menuitem"]';
const TITLE = "Re-send the November Northwind invoices";
const SECOND = "Write the 3.2 release notes";
const FRAME_BUDGET_MS = 50;
const REFRESH_MS = 61_000;
const CAPY_ITEM = /Capy/;
const ADA_ITEM = /Ada/;

const cell = (page: Page, title: string) =>
  page.locator(ROW).filter({ hasText: title }).locator(CELL).first();

const openSheet = async (page: Page) => {
  await page.goto(SHEET);
  await expect(page.getByText(TITLE).first()).toBeVisible({ timeout: 60_000 });
  await expectHydrated(page.getByRole("button", { name: "Display" }));
};

const armPaint = (page: Page) =>
  page.evaluate((selector) => {
    const timing = { start: 0, menu: 0, painted: 0, loading: false };
    Reflect.set(window, "agentPaint", timing);
    document.addEventListener(
      "pointerdown",
      () => {
        timing.start = performance.now();
        const check = () => {
          const menu = document.querySelector('[role="menu"]');
          if (menu !== null && timing.menu === 0) {
            timing.menu = performance.now();
          }
          timing.loading ||= (menu?.textContent ?? "").includes(
            "Loading agents"
          );
          const capy = [...document.querySelectorAll(selector)].some((item) =>
            (item.textContent ?? "").includes("Capy")
          );
          if (capy) {
            requestAnimationFrame(() => {
              timing.painted = performance.now();
            });
            return;
          }
          requestAnimationFrame(check);
        };
        check();
      },
      { capture: true, once: true }
    );
  }, CAPY);

const paintedIn = async (page: Page) => {
  await expect
    .poll(() =>
      page.evaluate(
        () => (Reflect.get(window, "agentPaint") as { painted: number }).painted
      )
    )
    .toBeGreaterThan(0);
  return page.evaluate(() => {
    const { loading, menu, painted, start } = Reflect.get(
      window,
      "agentPaint"
    ) as { loading: boolean; menu: number; painted: number; start: number };
    return { loading, menu: menu - start, ms: painted - start };
  });
};

const timedOpen = async (page: Page, title: string) => {
  await armPaint(page);
  await cell(page, title).click();
  const opened = await paintedIn(page);
  await page.getByRole("menuitem", { name: CAPY_ITEM }).hover();
  await expect(
    page.getByRole("menuitemcheckbox", { name: ADA_ITEM })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  return opened;
};

const captains = (page: Page, change: "add" | "remove") =>
  page.evaluate((value) => {
    const hook: unknown = Reflect.get(window, "todoSheetCaptain");
    if (typeof hook === "function") {
      hook(value);
    }
  }, change);

test.use({ viewport: { width: 1440, height: 900 } });

test("captain rows paint within a frame budget once the directory has loaded", async ({
  page,
}, info) => {
  await openSheet(page);
  const cold = await timedOpen(page, TITLE);
  const warm = await timedOpen(page, TITLE);
  const other = await timedOpen(page, SECOND);
  const opens = { cold, warm, other };
  info.annotations.push({
    type: "agent-menu",
    description: JSON.stringify(opens),
  });
  for (const { loading, ms } of Object.values(opens)) {
    expect(loading).toBe(false);
    expect(ms).toBeLessThan(FRAME_BUDGET_MS);
  }
});

test("the directory picks up a captain added or removed in the harness", async ({
  page,
}) => {
  await page.clock.install();
  await openSheet(page);
  const menu = page.getByRole("menu").last();
  const open = async () => {
    await cell(page, TITLE).click();
    await page.getByRole("menuitem", { name: CAPY_ITEM }).hover();
  };
  const close = async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
  };
  await open();
  await expect(menu).not.toContainText("Cleo");
  await close();

  await captains(page, "add");
  await page.clock.fastForward(REFRESH_MS);
  await open();
  await expect(menu).toContainText("Cleo");
  await close();

  await captains(page, "remove");
  await page.clock.fastForward(REFRESH_MS);
  await open();
  await expect(menu).toContainText("Ada");
  await expect(menu).not.toContainText("Cleo");
});

for (const theme of ["light", "dark"]) {
  test(`the pick menu lists captains in ${theme}`, async ({ page }, info) => {
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await openSheet(page);
    await cell(page, TITLE).click();
    await page.getByRole("menuitem", { name: CAPY_ITEM }).hover();
    await expect(
      page.getByRole("menuitemcheckbox", { name: ADA_ITEM })
    ).toBeVisible();
    const path = info.outputPath(`agent-pick-captains-${theme}.png`);
    await page.screenshot({ animations: "disabled", path });
    await info.attach(`agent-pick-captains-${theme}`, {
      path,
      contentType: "image/png",
    });
  });
}
