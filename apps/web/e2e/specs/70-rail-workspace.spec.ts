import {
  LINK_START_PATH,
  LINK_TICKET_PATH,
} from "@avazal/schema/desktop/bridge";
import { expect, test } from "@playwright/test";
import { expectHydrated } from "../hydration";
import {
  disconnectSlackOf,
  linkSlack,
  SLACK_CONTROL,
  slackWorkspaceId,
} from "../slack";

const WORKSPACE = "Avazal Test";
const MEMBERS = /\d+ members?/;
const SETTINGS_MENU_ITEM = /^Settings/;
const ORGANIZATION_SETTINGS = /\/w\/settings\/organization/;

test("the rail opens with the workspace logo and its menu", async ({
  page,
}) => {
  await page.goto("/w");
  const rail = page.getByRole("navigation", { name: "Apps" });
  const logo = rail.getByRole("button", { name: `${WORKSPACE} workspace` });
  await expect(logo).toBeVisible();
  await expect(logo).toHaveText("A");
  await page.screenshot({ path: test.info().outputPath("rail.png") });

  await logo.click();
  const menu = page.getByRole("menu");
  await expect(menu.getByText(WORKSPACE, { exact: true })).toBeVisible();
  await expect(menu.getByText(MEMBERS)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("menu.png") });

  await menu.getByRole("menuitem", { name: "Workspace settings" }).click();
  await expect(page).toHaveURL(ORGANIZATION_SETTINGS);
});

test("the account menu no longer lists workspaces", async ({ page }) => {
  await page.goto("/w");
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("button")
    .last()
    .click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(
    page.getByRole("menu").getByText("Workspaces", { exact: true })
  ).toHaveCount(0);
});

test("the chat account menu opens Profile settings", async ({ page }) => {
  await page.goto("/w/chat");
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("button", { name: "Account and status" })
    .click();
  await page.getByRole("menuitem", { name: SETTINGS_MENU_ITEM }).click();
  await expect(
    page.getByRole("heading", { name: "Profile", exact: true })
  ).toBeVisible();
});

test("the rail workspace menu starts Slack connect", async ({ page }) => {
  test.skip(
    !SLACK_CONTROL,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  const name = "Connect another Slack workspace";
  const rail = page.getByRole("navigation", { name: "Apps" });
  const logo = rail.getByRole("button", { name: `${WORKSPACE} workspace` });
  const menu = page.getByRole("menu");
  const connect = menu.getByRole("menuitem", { name });

  await page.goto("/w/chat");
  await expectHydrated(logo);
  await logo.click();
  await expect(connect).toHaveCount(0);

  try {
    await linkSlack(page);
    const workspaceId = await slackWorkspaceId(page);
    await page.goto(`/w/chat?workspace=${workspaceId}`);
    await expectHydrated(logo);
    await expect(rail.getByRole("button", { name })).toHaveCount(0);
    await expect(
      rail.getByRole("button", { name: "Toggle theme" })
    ).toBeVisible();
    await expect(
      rail.getByRole("button", { name: "Account and status" })
    ).toBeVisible();
    await rail.screenshot({ path: test.info().outputPath("rail.png") });

    await logo.click();
    await expect(connect).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Invite people" })
    ).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Workspace settings" })
    ).toBeVisible();
    await menu.screenshot({ path: test.info().outputPath("menu.png") });

    const startLink = (url: URL) => url.pathname === LINK_START_PATH;
    await page.route(startLink, (route) => route.fulfill({ status: 204 }));
    const [issued, started] = await Promise.all([
      page.waitForResponse(
        (response) => new URL(response.url()).pathname === LINK_TICKET_PATH,
        { timeout: 10_000 }
      ),
      page.waitForRequest((request) => startLink(new URL(request.url())), {
        timeout: 10_000,
      }),
      connect.click(),
    ]);
    expect(issued.ok()).toBe(true);
    expect(issued.request().postDataJSON()).toMatchObject({
      providerId: "slack",
    });
    expect(new URL(started.url()).searchParams.get("ticket")).toBeTruthy();
  } finally {
    await disconnectSlackOf(page);
  }
});
