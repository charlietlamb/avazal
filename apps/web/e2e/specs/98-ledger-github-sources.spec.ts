import { expect, type Page, test } from "@playwright/test";
import {
  GITHUB_INSTALLATION,
  useGitHubSourcesFixture,
} from "../ledger/support/github-sources-fixture";
import {
  appSource,
  githubSourceId,
  linearSource,
} from "../ledger/support/source-fixtures";

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL=/api/ledger"
);
test.setTimeout(120_000);

const manualSourcePath = /sources\/src_fixture/;
const sourcesPath = /\/sources\/?$/;
const API = "**/api/ledger/v1";
const SCRIPT_URL = "javascript:alert(document.domain)";

const connect = (page: Page) =>
  page.getByRole("button", { name: "Connect GitHub", exact: true });
const installationActions = (page: Page, account: string) =>
  page.getByRole("button", { name: `${account} actions` });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });

const sourceTile = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test("connects GitHub from the Sources grid alongside manual webhooks, then disconnects without removing the app on GitHub", async ({
  page,
}) => {
  const disconnections = await useGitHubSourcesFixture(page, {
    manualWebhook: true,
  });
  await page.goto("/sources");
  await expect(connect(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Add source" }).click();
  await expect(sourceTile(page, "GitHub webhook")).toHaveCount(0);
  await sourceTile(page, "GitHub").click();
  await page.getByRole("button", { name: "Connect 1" }).click();
  const record = page.getByRole("dialog");
  await expect(
    record.getByRole("heading", { name: "What to record" })
  ).toBeVisible({ timeout: 60_000 });
  await expect(record.getByText("GitHub repositories")).toBeVisible();
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(record).toHaveCount(0);
  await page.goto("/sources");
  await expect(page.getByText("GitHub · 2 repositories")).toBeVisible();
  await expect(page.getByText("Engineering events")).toBeVisible();

  await installationActions(page, GITHUB_INSTALLATION.account).click();
  await expect(
    page.getByRole("menuitem", { name: "Manage on GitHub" })
  ).toHaveAttribute("href", GITHUB_INSTALLATION.manageUrl);
  await page.getByRole("menuitem", { name: "Disconnect…" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Disconnect", exact: true })
    .click();
  await expect(page.getByText("GitHub · 0 repositories")).toBeVisible();
  await expect(page.getByText("Disconnected", { exact: true })).toBeVisible();
  expect(disconnections).toEqual([
    { id: githubSourceId(GITHUB_INSTALLATION.installationId) },
  ]);
  await page.getByRole("button", { name: "Reconnect", exact: true }).click();
  await expect(page.getByText("GitHub · 3 repositories")).toBeVisible({
    timeout: 60_000,
  });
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
      mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 }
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
    toast(page, "Waiting for a GitHub organization owner to approve")
  ).toBeVisible({ timeout: 60_000 });
  await expect(page).toHaveURL(sourcesPath);
  await expect(page.getByText("GitHub · 2 repositories")).toBeVisible();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await expect(connect(page)).toHaveCount(0);
  await expect(
    installationActions(page, GITHUB_INSTALLATION.account)
  ).toHaveCount(0);
});

test("shows first-event failure and re-verifies access for the existing installation", async ({
  page,
}) => {
  await useGitHubSourcesFixture(page, {
    connections: [{ ...GITHUB_INSTALLATION, status: "error" }],
  });
  await page.goto("/sources");

  await expect(
    page.getByText("Needs attention", { exact: true })
  ).toBeVisible();
  await installationActions(page, GITHUB_INSTALLATION.account).click();
  await page.getByRole("menuitem", { name: "Re-verify access" }).click();
  await expect(toast(page, "GitHub connected")).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText("GitHub · 3 repositories")).toBeVisible();
  await expect(page.getByText("Waiting", { exact: true })).toBeVisible();
});

test("a script URL from the server is never offered or followed", async ({
  page,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    return dialog.dismiss();
  });
  await useGitHubSourcesFixture(page, {
    connections: [{ ...GITHUB_INSTALLATION, status: "error" }],
  });
  await page.route(`${API}/sources.connect`, (route) =>
    route.fulfill({ json: { url: SCRIPT_URL } })
  );
  await page.goto("/sources");
  await installationActions(page, GITHUB_INSTALLATION.account).click();
  await page.getByRole("menuitem", { name: "Re-verify access" }).click();
  await expect(toast(page, "Couldn’t open GitHub")).toBeVisible();

  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({
      json: {
        items: [
          appSource({
            ...GITHUB_INSTALLATION,
            manageUrl: SCRIPT_URL,
            status: "error",
          }),
        ],
      },
    })
  );
  await page.goto("/sources");
  await installationActions(page, GITHUB_INSTALLATION.account).click();
  await expect(
    page.getByRole("menuitem", { name: "Disconnect…" })
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Manage on GitHub" })
  ).toHaveCount(0);
  await expect(page.locator(`a[href^="javascript:"]`)).toHaveCount(0);
  expect(dialogs).toEqual([]);
});

test("hides GitHub setup when the app isn’t configured", async ({ page }) => {
  await useGitHubSourcesFixture(page, { configured: false });
  await page.goto("/sources");
  await expect(connect(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(sourceTile(page, "Webhook")).toBeVisible();
  await expect(sourceTile(page, "GitHub")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  for (const mobile of [false, true]) {
    const device = mobile ? "mobile" : "desktop";
    test(`captures ${device} Sources in ${theme}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(
        mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 }
      );
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await useGitHubSourcesFixture(page, {
        manualWebhook: true,
        connections: [
          {
            ...GITHUB_INSTALLATION,
            status: "live",
            lastEvent: {
              at: new Date().toISOString(),
              title: "Ada merged #42 Ship the Sources list",
            },
          },
          {
            ...GITHUB_INSTALLATION,
            account: "example-ops",
            installationId: "456",
            status: "error",
          },
          {
            ...GITHUB_INSTALLATION,
            account: "example-labs",
            installationId: "789",
            repositories: 0,
            status: "disconnected",
          },
        ],
        extra: [
          linearSource({
            organizationId: "lin_fixture",
            name: "Example product",
            status: "waiting",
          }),
        ],
      });
      await page.goto(theme === "dark" ? "/sources?view=grid" : "/sources");
      await expect(page.getByText("example-ops")).toBeVisible();
      await expect(page.getByText("Example product")).toBeVisible();
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${theme}\\b`)
      );
      await expect(page.getByPlaceholder("Search sources")).toBeInViewport();
      await page.evaluate(() => document.fonts.ready);
      const name = `github-sources-${device}-${theme}`;
      const path = testInfo.outputPath(`${name}.png`);
      await page.screenshot({ path, animations: "disabled" });
      await testInfo.attach(name, { path, contentType: "image/png" });
      if (theme === "dark") {
        await page.goto("/sources");
      }
      await installationActions(page, GITHUB_INSTALLATION.account).click();
      await expect(
        page.getByRole("menuitem", { name: "Disconnect…" })
      ).toBeVisible();
      const menuPath = testInfo.outputPath(`${name}-menu.png`);
      await page.screenshot({ path: menuPath, animations: "disabled" });
      await testInfo.attach(`${name}-menu`, {
        path: menuPath,
        contentType: "image/png",
      });
    });
  }
}
