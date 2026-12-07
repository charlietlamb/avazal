import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";

const LOG_OPEN = /\/\?.*open=/;
const DEFAULT_WIDTH = 440;
const MIN_WIDTH = 300;
const MAX_WIDTH = 640;

test.setTimeout(180_000);
test.skip(
  Boolean(process.env.VITE_LEDGER_API_URL),
  "reads the in-browser Ledger mock"
);
test.use({ viewport: { width: 1440, height: 900 } });

const openEvent = async (page: Page) => {
  await openLedger(page, "/");
  await page.getByText("#1184").first().click();
  await expect(page).toHaveURL(LOG_OPEN);
};

const paneOf = (page: Page) => {
  const pane = page.getByRole("complementary", { name: "Event" });
  return {
    pane,
    handle: page.getByRole("separator", { name: "Resize side pane" }),
    width: () => pane.evaluate((e) => e.getBoundingClientRect().width),
  };
};

for (const theme of ["light", "dark"] as const) {
  test(`the Log event pane resizes, persists and resets · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openEvent(page);
    const { handle, width } = paneOf(page);
    await expect(handle).toBeVisible();
    await expect.poll(width).toBeCloseTo(DEFAULT_WIDTH, 0);
    await page.screenshot({ path: info.outputPath(`default-${theme}.png`) });

    const edge = await handle.boundingBox();
    if (!edge) {
      throw new Error("Missing resize handle");
    }
    await page.mouse.move(edge.x + edge.width / 2, edge.y + 200);
    await page.mouse.down();
    await page.mouse.move(edge.x - 100, edge.y + 200, { steps: 15 });
    await page.mouse.up();
    await expect.poll(width).toBeGreaterThan(520);

    await handle.focus();
    const dragged = await width();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(width).toBeGreaterThan(dragged);
    await page.keyboard.press("End");
    await expect.poll(width).toBeCloseTo(MIN_WIDTH, 0);
    await page.screenshot({ path: info.outputPath(`min-${theme}.png`) });
    await page.keyboard.press("Home");
    await expect.poll(width).toBeCloseTo(MAX_WIDTH, 0);
    await page.screenshot({ path: info.outputPath(`max-${theme}.png`) });

    await page.reload();
    await expect(handle).toBeVisible();
    await expect.poll(width).toBeCloseTo(MAX_WIDTH, 0);

    await handle.dblclick();
    await expect.poll(width).toBeCloseTo(DEFAULT_WIDTH, 0);
  });
}

test("the Log event pane covers the list on a phone", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark" });
  await openEvent(page);
  const { handle, width } = paneOf(page);
  await expect(handle).toBeHidden();
  await expect.poll(width).toBeGreaterThan(340);
  await expect(
    page.getByRole("heading", { name: "Log", exact: true })
  ).toBeHidden();
  await page.screenshot({ path: info.outputPath("phone-dark.png") });
});
