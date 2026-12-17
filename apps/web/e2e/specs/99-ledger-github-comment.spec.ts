import { expect, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.setTimeout(180_000);
test.use({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: 2 });

const comment = "evt_02person1105commented1171";
const COMMENT_ROW = /1171/;
const commentText = [
  "**Review the following changes in direct dependencies.** Learn more about [Socket for GitHub](https://socket.dev/).",
  "",
  "<table>",
  "<thead><tr>",
  '<th>Diff</th><th width="200px">Package</th><th>Supply Chain<br/>Security</th><th>Vulnerability</th><th>Quality</th><th>Maintenance</th><th>License</th>',
  "</tr></thead>",
  "<tbody><tr>",
  '<td><img src="https://github-app-statics.socket.dev/diff-added.svg" alt="Added" width="20" height="20"></td>',
  '<td><a href="https://socket.dev/npm/package/synthetic-package">synthetic-package@2.0.0</a></td>',
  '<td><img src="https://github-app-statics.socket.dev/score-61.svg" alt="61" width="20" height="20"></td>',
  "<td>Pass</td><td>Pass</td><td>Pass</td><td>MIT</td>",
  "</tr></tbody>",
  "</table>",
  "",
  "The markup example is `<table>`.",
].join("\n");
const icon = (text: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" fill="#218347"/><text x="10" y="14" fill="white" text-anchor="middle" font-size="11">${text}</text></svg>`;

for (const theme of ["dark", "light"] as const) {
  test(`the GitHub comment table scrolls inside the event pane · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openLedger(page, "/log", {
      bulk: false,
      events: [comment],
      eventText: { [comment]: commentText },
    });
    await page.route("https://github-app-statics.socket.dev/*.svg", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: icon(route.request().url().endsWith("score-61.svg") ? "61" : "+"),
      })
    );
    await page
      .getByTestId("log-scroll")
      .getByRole("button", { name: COMMENT_ROW })
      .click();

    const pane = page.getByRole("complementary", { name: "Event" });
    const message = pane.getByRole("region", { name: "Message" });
    const table = message.getByRole("table");
    const row = message.getByRole("row").last();
    const added = row.getByRole("img", { name: "Added" });
    await expect(
      message.getByText("Review the following", { exact: false })
    ).toBeVisible();
    await expect(
      table.getByRole("columnheader", { name: "Supply Chain Security" })
    ).toBeVisible();
    await expect(
      row.getByRole("link", { name: "synthetic-package@2.0.0" })
    ).toHaveAttribute(
      "href",
      "https://socket.dev/npm/package/synthetic-package"
    );
    await expect(message.locator("code")).toHaveText("<table>");
    await expect
      .poll(() =>
        added.evaluate((image: HTMLImageElement) => image.naturalWidth)
      )
      .toBeGreaterThan(0);
    expect((await added.boundingBox())?.width).toBe(20);
    const tableScroll = table.locator("..");
    expect(
      await tableScroll.evaluate((element) => element.scrollWidth)
    ).toBeGreaterThan(
      await tableScroll.evaluate((element) => element.clientWidth)
    );
    const shell = await pane.boundingBox();
    expect(shell?.width).toBe(440);
    expect(
      await pane.evaluate(
        (element) => element.scrollWidth - element.clientWidth
      )
    ).toBe(0);

    await pane.screenshot({
      path: info.outputPath(`github-comment-${theme}.png`),
    });
    await tableScroll.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    await expect
      .poll(() => tableScroll.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
    await expect(table.getByRole("cell", { name: "MIT" })).toBeInViewport();
    await expect(pane.getByRole("button", { name: "Copy JSON" })).toBeVisible();
    expect(await pane.boundingBox()).toEqual(shell);
  });
}
