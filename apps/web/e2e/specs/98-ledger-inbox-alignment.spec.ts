import { expect, type Locator, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { demoOnly, mockOnly } from "../ledger/support/tier";

const SELECTED_ASK = "ask_01acmewebhookretriescharli";
const NOW = /^Now$/;
const ROW_TITLE = "span.truncate[title]";
async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) {
    throw new Error(`Inbox layout is not visible: ${locator}`);
  }
  return { ...rect, right: rect.x + rect.width, bottom: rect.y + rect.height };
}

mockOnly();
demoOnly();
test.use({ viewport: { width: 1440, height: 900 } });

for (const colorScheme of ["light", "dark"] as const) {
  test(`aligns the Inbox list with its header in ${colorScheme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme });
    await openLedger(page, `/inbox?open=${SELECTED_ASK}`);
    const main = page.locator("main");
    const header = main.locator("header").filter({
      has: page.getByRole("heading", { name: "Inbox", exact: true }),
    });
    const list = header.locator("..");
    const group = list.getByRole("heading", { name: NOW });
    const row = list.locator(`a[href$="${SELECTED_ASK}"]`);
    const rows = list.locator('a[href*="open=ask_"]');
    const firstTitle = rows.first().locator(ROW_TITLE);
    const filterIcon = header
      .getByRole("button", { name: "Tune Inbox" })
      .locator("svg");
    const activity = main.getByRole("button", {
      name: "Activity",
      exact: true,
    });

    await expect(activity).toBeVisible();
    await expect(row).toHaveAttribute("aria-current", "page");

    const [
      column,
      listHeader,
      title,
      groupLabel,
      rowTitle,
      rowBox,
      first,
      timestamp,
      filterGlyph,
      groupBox,
    ] = await Promise.all([
      box(list),
      box(header),
      box(header.getByRole("heading", { name: "Inbox", exact: true })),
      box(group.getByText("Now", { exact: true })),
      box(row.locator(ROW_TITLE)),
      box(row),
      box(firstTitle),
      box(row.locator("span.tabular-nums").first()),
      box(filterIcon),
      box(group),
    ]);

    expect({
      sidebarWidth: column.width,
      background: [rowBox.x - column.x, column.right - rowBox.right],
      content: [
        title.x - column.x,
        groupLabel.x - column.x,
        rowTitle.x - column.x,
        column.right - timestamp.right,
        column.right - filterGlyph.right,
        column.right - groupBox.right + groupLabel.x - groupBox.x,
      ],
      rhythm: [groupLabel.y - listHeader.bottom, first.y - groupLabel.bottom],
      headerHeight: listHeader.height,
      rowHeight: rowBox.height,
    }).toEqual({
      sidebarWidth: 400,
      background: [8, 8],
      content: [20, 20, 50, 20, 20, 20],
      rhythm: [6, 16],
      headerHeight: 54,
      rowHeight: 60,
    });

    await list.screenshot({
      path: info.outputPath(`inbox-${colorScheme}.png`),
    });

    await list.getByRole("button", { name: "Later" }).click();
    const done = main.getByRole("button", { name: "Done" });
    for (let remaining = await rows.count(); remaining > 0; remaining -= 1) {
      await expect(done).toBeEnabled();
      await page.keyboard.press("e");
      await expect(rows).toHaveCount(remaining - 1);
    }
    await expect(list.getByText("Nothing needs you")).toBeVisible();
    await expect(list.getByRole("link")).toHaveCount(0);
    expect(await box(filterIcon)).toEqual(filterGlyph);
    await list.screenshot({
      path: info.outputPath(`inbox-empty-${colorScheme}.png`),
    });
  });
}
