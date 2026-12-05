import { expect, type Page, test } from "@playwright/test";
import {
  GITHUB_INSTALLATION,
  useGitHubSourcesFixture,
} from "../ledger/support/github-sources-fixture";

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL=/api/ledger"
);
test.setTimeout(120_000);

const manualSourcePath = /sources\/src_fixture/;

const connect = (page: Page) =>
  page.getByRole("button", { name: "Connect GitHub", exact: true });
const appSection = (page: Page) =>
  page.getByRole("region", { name: "GitHub App" });

test("walks from manual webhook to app setup, then disconnects without removing the app on GitHub", async ({
  page,
}) => {
  const disconnections = await useGitHubSourcesFixture(page, {
    manualWebhook: true,
  });
  await page.goto("/sources");
  await expect(connect(page)).toBeDisabled();
  await expect(
    appSection(page).getByText("Retire manual GitHub webhooks", {
      exact: false,
    })
  ).toBeVisible();

  await page.getByRole("button", { name: "Add source" }).click();
  await expect(
    page.getByRole("button", { name: "GitHub webhook", exact: true })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Grid view" }).click();
  await expect(connect(page)).toBeDisabled();

  await page
    .getByRole("button", { name: "Retire webhook", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Retire webhook" })
    .click();
  await expect(connect(page)).toBeEnabled();
  await connect(page).click();
  await expect(page).toHaveURL("/sources?github=connected");
  await expect(
    page.getByRole("status").filter({ hasText: "GitHub setup complete" })
  ).toBeVisible({ timeout: 60_000 });
  await expect(
    appSection(page).getByText("2 repositories · Waiting for events")
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Manage on GitHub" })
  ).toHaveAttribute("href", GITHUB_INSTALLATION.manageUrl);

  await expect(
    page.getByRole("button", { name: "Reconnect", exact: true })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(
    page.getByRole("button", { name: "GitHub webhook", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Webhook", exact: true })
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Disconnect", exact: true })
    .click();
  await expect(
    appSection(page).getByText("0 repositories · Disconnected")
  ).toBeVisible();
  expect(disconnections).toEqual([
    { installationId: GITHUB_INSTALLATION.installationId },
  ]);
  await expect(
    page.getByRole("button", { name: "Reconnect", exact: true })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(
    page.getByRole("button", { name: "GitHub webhook", exact: true })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Reconnect GitHub" }).click();
  await expect(page).toHaveURL("/sources?github=connected");
  await expect(
    appSection(page).getByText("3 repositories · Waiting for events")
  ).toBeVisible();
});

test("lets a workspace member retire a manual webhook from its detail page", async ({
  page,
}, testInfo) => {
  await useGitHubSourcesFixture(page, { manualWebhook: true, member: true });
  await page.goto("/sources");
  const retire = page.getByRole("button", {
    name: "Retire webhook",
    exact: true,
  });
  await expect(retire).toBeVisible();
  await expect(connect(page)).toHaveCount(0);

  await page.getByRole("link", { name: "Engineering events" }).click();
  await expect(page).toHaveURL(manualSourcePath);
  const headerRetire = page
    .locator("header")
    .filter({ has: retire })
    .getByRole("button", { name: "Retire webhook", exact: true });
  await expect(headerRetire).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("manual-webhook-detail.png"),
  });
  await headerRetire.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Retire webhook" })
    .click();
  await expect(page.getByText("Retired", { exact: true })).toBeVisible();
  await expect(retire).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Send test event" })
  ).toHaveCount(0);
});

test("shows paused state to members without admin actions, and reports approval without claiming success", async ({
  page,
}) => {
  await useGitHubSourcesFixture(page, {
    connections: [{ ...GITHUB_INSTALLATION, status: "paused" }],
    member: true,
  });
  await page.goto("/sources?github=approval");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "waiting for an organization owner" })
  ).toBeVisible({ timeout: 60_000 });
  await expect(
    appSection(page).getByText("2 repositories · Paused")
  ).toBeVisible();
  await expect(connect(page)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Verify repository access" })
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Manage on GitHub" })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Disconnect", exact: true })
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Dismiss GitHub setup message" })
    .click();
  await expect(page).toHaveURL("/sources/");
});

test("shows first-event failure and verifies updated access for the existing installation", async ({
  page,
}) => {
  await useGitHubSourcesFixture(page, {
    connections: [{ ...GITHUB_INSTALLATION, status: "error" }],
  });
  await page.goto("/sources");

  const row = appSection(page).getByRole("listitem");
  await expect(row.getByText("Couldn’t record the first event")).toBeVisible();
  await expect(row.getByText("Waiting for events")).toHaveCount(0);
  await expect(
    row.getByRole("link", { name: "Manage on GitHub" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(
    page.getByRole("button", { name: "GitHub webhook", exact: true })
  ).toHaveCount(0);
  await page.keyboard.press("Escape");

  await row.getByRole("button", { name: "Verify repository access" }).click();
  await expect(page).toHaveURL("/sources?github=connected");
  await expect(row.getByText("3 repositories", { exact: false })).toBeVisible({
    timeout: 60_000,
  });
  await expect(row).toHaveCount(1);
});

test("keeps manual GitHub setup available when the app isn’t configured", async ({
  page,
}) => {
  await useGitHubSourcesFixture(page, { configured: false });
  await page.goto("/sources");
  await expect(
    appSection(page).getByText("GitHub App setup isn’t available.")
  ).toBeVisible();
  await expect(connect(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(
    page.getByRole("button", { name: "GitHub webhook", exact: true })
  ).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  for (const mobile of [false, true]) {
    const device = mobile ? "mobile" : "desktop";
    test(`captures ${device} Sources in ${theme}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(
        mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }
      );
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await useGitHubSourcesFixture(page, {
        connections: [
          GITHUB_INSTALLATION,
          {
            ...GITHUB_INSTALLATION,
            account: "example-ops",
            installationId: "456",
            status: "error",
          },
        ],
      });
      await page.goto(theme === "dark" ? "/sources?view=grid" : "/sources");
      await expect(
        appSection(page).getByText("2 repositories · Waiting for events")
      ).toBeVisible();
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${theme}\\b`)
      );
      await expect(connect(page)).toBeInViewport();
      await expect(
        page.getByRole("link", { name: "Manage on GitHub" }).last()
      ).toBeInViewport();
      await page.evaluate(() => document.fonts.ready);
      const name = `github-sources-${device}-${theme}`;
      const path = testInfo.outputPath(`${name}.png`);
      await page.screenshot({ path, animations: "disabled" });
      await testInfo.attach(name, { path, contentType: "image/png" });
    });
  }
}
