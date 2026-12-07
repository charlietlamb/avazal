import { expect, test } from "@playwright/test";
import {
  catalogOf,
  slackSource,
  targetPage,
} from "../ledger/support/source-fixtures";

const API = "**/api/ledger/v1";
const SOURCE = slackSource(
  { id: "src_slack_fixture", name: "Autumn", status: "live" },
  { connected: true, organization: true, people: 2 }
);
const CHANNELS = [
  { id: "C_SOCIAL", name: "social", recorded: true, members: 12 },
  { id: "C_ALL", name: "all-slack", recorded: false, members: 30 },
  { id: "C_CUST", name: "customers", recorded: true, members: 9 },
  {
    id: "C_RECASE",
    name: "recase-frame",
    recorded: false,
    members: 4,
    restricted: true,
  },
];

for (const theme of ["dark", "light"] as const) {
  for (const layout of ["header", "below", "sidebar"]) {
    test(`mock ${layout} ${theme}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await page.addInitScript(
        ([t, l]) => {
          localStorage.setItem("theme", t);
          localStorage.setItem("mock-tabs", l);
        },
        [theme, layout]
      );
      await page.route(`${API}/sources.catalog`, (route) =>
        route.fulfill({ json: catalogOf("webhook", "slack") })
      );
      await page.route(`${API}/sources.list`, (route) =>
        route.fulfill({ json: { items: [SOURCE] } })
      );
      await page.route(`${API}/sources.get`, (route) =>
        route.fulfill({ json: SOURCE })
      );
      await page.route(`${API}/deliveries.list`, (route) =>
        route.fulfill({ json: { items: [] } })
      );
      await page.route(`${API}/targets.list`, (route) =>
        route.fulfill({ json: targetPage(CHANNELS) })
      );
      await page.goto(`/sources/${SOURCE.id}`);
      await page.getByRole("button", { name: "Edit your channels" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText("#social").first()).toBeVisible();
      await dialog.screenshot({
        path: testInfo.outputPath(`${layout}-personal-${theme}.png`),
      });
      if (layout === "sidebar") {
        await dialog.getByRole("button", { name: "Organization" }).click();
      } else {
        await dialog.getByRole("radio", { name: "Organization" }).click();
      }
      await expect(dialog.getByText("visibly join")).toBeVisible();
      await dialog.screenshot({
        path: testInfo.outputPath(`${layout}-organization-${theme}.png`),
      });
    });
  }
}
