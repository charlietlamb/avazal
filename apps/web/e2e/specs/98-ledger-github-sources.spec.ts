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
const sourcesPath = /\/sources\/?$/;

const connect = (page: Page) =>
  page.getByRole("button", { name: "Connect GitHub", exact: true });
const appSection = (page: Page) =>
  page.getByRole("region", { name: "GitHub App" });

const addSourceTile = (page: Page, name: string) =>
  page.getByRole("dialog").getByRole("button", { name, exact: true });

test("connects GitHub from Add source alongside manual webhooks, then disconnects without removing the app on GitHub", async ({
  page,
}) => {
  const disconnections = await useGitHubSourcesFixture(page, {
    manualWebhook: true,
  });
  await page.goto("/sources");
  await expect(connect(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Add source" }).click();
  await expect(addSourceTile(page, "GitHub webhook")).toHaveCount(0);
  await addSourceTile(page, "GitHub").click();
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
  await expect(page.getByText("Engineering events")).toBeVisible();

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
  await page.getByRole("button", { name: "Reconnect GitHub" }).click();
  await expect(page).toHaveURL("/sources?github=connected");
  await expect(
    appSection(page).getByText("3 repositories · Waiting for events")
  ).toBeVisible();
});

test("lets a workspace member remove a manual webhook from its detail page", async ({
  page,
}) => {
  await useGitHubSourcesFixture(page, { manualWebhook: true, member: true });
  await page.goto("/sources");
  const actions = page.getByRole("button", {
    name: "Engineering events actions",
  });
  await expect(actions).toBeVisible();
  await expect(connect(page)).toHaveCount(0);

  await page.getByRole("link", { name: "Engineering events" }).click();
  await expect(page).toHaveURL(manualSourcePath);
  await expect(
    page.getByRole("heading", { name: "Engineering events", level: 1 })
  ).toBeVisible();
  await actions.click();
  await page.getByRole("menuitem", { name: "Remove source" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Remove Engineering events?")).toBeVisible();
  await dialog.getByRole("button", { name: "Remove source" }).click();
  await expect(page).toHaveURL(sourcesPath);
  await expect(
    page.getByRole("link", { name: "Engineering events" })
  ).toHaveCount(0);
});

for (const mobile of [false, true]) {
  const device = mobile ? "mobile" : "desktop";
  test(`captures the ${device} Remove source menu and confirmation`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(
      mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }
    );
    await useGitHubSourcesFixture(page, { manualWebhook: true });
    await page.goto("/sources");
    await page
      .getByRole("button", { name: "Engineering events actions" })
      .click();
    const item = page.getByRole("menuitem", { name: "Remove source" });
    await expect(item).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const menu = testInfo.outputPath(`remove-source-menu-${device}.png`);
    await page.screenshot({ path: menu, animations: "disabled" });
    await testInfo.attach(`remove-source-menu-${device}`, {
      path: menu,
      contentType: "image/png",
    });
    await item.click();
    await expect(
      page.getByRole("dialog").getByText("Remove Engineering events?")
    ).toBeVisible();
    const confirm = testInfo.outputPath(`remove-source-confirm-${device}.png`);
    await page.screenshot({ path: confirm, animations: "disabled" });
    await testInfo.attach(`remove-source-confirm-${device}`, {
      path: confirm,
      contentType: "image/png",
    });
  });
}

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
  await row.getByRole("button", { name: "Verify repository access" }).click();
  await expect(page).toHaveURL("/sources?github=connected");
  await expect(row.getByText("3 repositories", { exact: false })).toBeVisible({
    timeout: 60_000,
  });
  await expect(row).toHaveCount(1);
});

test("hides GitHub setup when the app isn’t configured", async ({ page }) => {
  await useGitHubSourcesFixture(page, { configured: false });
  await page.goto("/sources");
  await expect(
    appSection(page).getByText("GitHub App setup isn’t available.")
  ).toBeVisible();
  await expect(connect(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(addSourceTile(page, "Webhook")).toBeVisible();
  await expect(addSourceTile(page, "GitHub")).toHaveCount(0);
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
      await expect(
        page.getByRole("button", { name: "Add source" })
      ).toBeInViewport();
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
