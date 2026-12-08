import { expect, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const SELECTED_ASK = "ask_01acmewebhookretriescharli";
const NEEDS_YOU = /^Needs you/;
const SELECTED_ROW = /\bbg-selected\b/;

mockOnly();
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
    const group = list.getByRole("heading", { name: NEEDS_YOU });
    const row = list.locator(`a[href$="${SELECTED_ASK}"]`);
    const firstRow = list.locator('a[href*="open=ask_"]').first();
    const detailHeader = main.locator("header").nth(1);
    const activity = main.getByRole("button", {
      name: "Activity",
      exact: true,
    });

    await expect(activity).toBeVisible();
    await expect(row).toHaveClass(SELECTED_ROW);

    const [
      column,
      listHeader,
      titleIcon,
      groupLabel,
      rowTitle,
      rowBox,
      first,
      detail,
      tab,
    ] = await Promise.all([
      list.boundingBox(),
      header.boundingBox(),
      header.locator("[data-layout-rider] > svg").boundingBox(),
      group.getByText("Needs you", { exact: true }).boundingBox(),
      row.locator("span[title]").first().boundingBox(),
      row.boundingBox(),
      firstRow.boundingBox(),
      detailHeader.boundingBox(),
      activity.boundingBox(),
    ]);

    if (
      !(
        column &&
        listHeader &&
        titleIcon &&
        groupLabel &&
        rowTitle &&
        rowBox &&
        first &&
        detail &&
        tab
      )
    ) {
      throw new Error("Inbox layout is not visible");
    }

    const measured = {
      backgroundInset: rowBox.x - column.x,
      backgroundRightInset: column.x + column.width - rowBox.x - rowBox.width,
      groupInset: groupLabel.x - column.x,
      headerInset: titleIcon.x - column.x,
      rowInset: rowTitle.x - column.x,
      headerHeight: listHeader.height,
      headerBottomDelta:
        listHeader.y + listHeader.height - detail.y - detail.height,
      firstRowOffset: first.y - (detail.y + detail.height),
      activityCenterDelta:
        groupLabel.y + groupLabel.height / 2 - tab.y - tab.height / 2,
    };

    await main.screenshot({
      path: info.outputPath(`inbox-${colorScheme}.png`),
    });
    expect(measured).toEqual({
      backgroundInset: 20,
      backgroundRightInset: 20,
      groupInset: 32,
      headerInset: 32,
      rowInset: 32,
      headerHeight: 52,
      headerBottomDelta: 0,
      firstRowOffset: 38,
      activityCenterDelta: 0,
    });
  });
}
