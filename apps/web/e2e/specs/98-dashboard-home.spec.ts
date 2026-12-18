import { expect, type Page, test } from "@playwright/test";
import { mockOnly } from "../ledger/support/tier";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;

const SIGN_IN_FAILED = /sign-in didn.t finish/i;

const AVATAR = "[data-slot=filter-icon] > *";

const dashboardHeading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });

const nav = (page: Page) => page.getByRole("navigation", { name: "Dashboard" });

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const path of ["/", "/workspace"]) {
    test(`${path} shows the landing actions and reduced-motion demo`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await expect(
        page.locator('[data-workspace-demo="complete"]')
      ).toBeVisible({
        timeout: LOADED,
      });
      await expect(
        page.getByRole("button", { name: "Pause Workspace demo" })
      ).toHaveCount(0);
      const download = page.getByRole("link", {
        name: "Download",
        exact: true,
      });
      const viewSource = page.getByRole("link", { name: "View source" });
      await expect(download).toHaveCount(2, { timeout: LOADED });
      await expect(viewSource).toHaveCount(1);
      await expect(viewSource).toBeVisible();
      await expect(viewSource).toHaveAttribute(
        "href",
        "https://github.com/charlietlamb/avazal"
      );
      await expect(viewSource.locator('svg[aria-hidden="true"]')).toBeVisible();
      await expect(
        page.locator("header").getByRole("link", { name: "View source" })
      ).toHaveCount(0);
      for (const index of [0, 1]) {
        await expect(download.nth(index)).toBeVisible();
        await expect(download.nth(index)).toHaveAttribute("href", "/download");
        await expect(
          download.nth(index).locator('svg[aria-hidden="true"]')
        ).toBeVisible();
      }
      await expect(nav(page)).toHaveCount(0);
      await download.last().click();
      await expect(dashboardHeading(page, "Avazal for Mac.")).toBeVisible();
    });
  }

  test("a dashboard page asks for the Workspace sign-in", async ({ page }) => {
    for (const path of ["/chains", "/settings/general"]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: "Sign in to Avazal" }),
        path
      ).toBeVisible({ timeout: LOADED });
    }
  });
});

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => {
    await signInWithTestOrg(page);
  });

  test("the Ledger Log and its old event links remain accessible", async ({
    page,
  }) => {
    await page.goto("/log");
    await expect(dashboardHeading(page, "Log")).toBeVisible({
      timeout: LOADED,
    });
    await expect(nav(page).getByRole("link", { name: "Inbox" })).toHaveCount(0);
    await page.goto("/?open=evt_01log1042githubmerged1184#event", {
      waitUntil: "commit",
    });
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/log" &&
        url.searchParams.get("open") === "evt_01log1042githubmerged1184" &&
        url.hash === "#event"
    );
  });

  test("a sign-in error on / is shown and cleared even with a live session", async ({
    page,
  }) => {
    await page.goto("/log");
    await expect(dashboardHeading(page, "Log")).toBeVisible({
      timeout: LOADED,
    });
    await page.goto("/?error=state_mismatch");
    await expect(page.getByText(SIGN_IN_FAILED)).toBeVisible({
      timeout: LOADED,
    });
    await expect(page).toHaveURL(
      (url) => !url.searchParams.has("error") && url.pathname === "/w/chat"
    );
  });

  test.describe("with its own session", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("the user menu opens the profile and signs out", async ({ page }) => {
      await page.goto("/log");
      const user = nav(page).getByRole("button", { name: "Charlie Lamb" });
      await user.click({ timeout: LOADED });
      await page.getByRole("menuitem", { name: "Profile" }).click();
      await expect(page).toHaveURL(
        (url) => url.pathname === "/settings/profile"
      );
      await page.goto("/log");
      await nav(page).getByRole("button", { name: "Charlie Lamb" }).click({
        timeout: LOADED,
      });
      await page.getByRole("menuitem", { name: "Sign out" }).click();
      await expect(
        page.locator("header").getByRole("link", { name: "Download" })
      ).toBeVisible({ timeout: LOADED });
    });
  });

  test("the Chains person filter shows each member's avatar", async ({
    page,
  }) => {
    await page.goto("/chains");
    const person = page.getByRole("button", { name: "Person Anyone" });
    await person.click({ timeout: LOADED });
    const options = page.getByRole("menuitemradio");
    await expect(options.first()).toHaveText("Anyone");
    await expect(options.first().locator(AVATAR)).toHaveCount(0);
    const charlie = options.filter({ hasText: "Charlie Lamb" });
    await expect(charlie.locator(AVATAR)).toHaveCSS("width", "16px");
    await charlie.click();
    await expect(page).toHaveURL((url) => url.searchParams.has("person"));
    const chip = page.getByRole("button", { name: "Person Charlie Lamb" });
    await expect(chip.locator(AVATAR)).toHaveCSS("width", "16px");
  });

  test("the Chains state filter shows each state's icon", async ({ page }) => {
    await page.goto("/chains");
    await page
      .getByRole("button", { name: "State Any" })
      .click({ timeout: LOADED });
    const options = page.getByRole("menuitemradio");
    await expect(options.first()).toHaveText("Any");
    await expect(options.first().locator(AVATAR)).toHaveCount(0);
    const icon = (name: string) =>
      options.filter({ hasText: name }).locator("[data-todo-status]");
    await expect(icon("In progress")).toHaveAttribute(
      "data-todo-status",
      "doing"
    );
    await expect(icon("In review")).toHaveAttribute(
      "data-todo-status",
      "review"
    );
    const textLeft = (name: string) =>
      options.filter({ hasText: name }).evaluate((row) => {
        const range = document.createRange();
        range.selectNodeContents(row.lastChild ?? row);
        return range.getBoundingClientRect().left;
      });
    expect(await textLeft("Any")).toBe(await textLeft("Todo"));
    await options.filter({ hasText: "In review" }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("state") === "in_review"
    );
    await expect(
      page
        .getByRole("button", { name: "State In review" })
        .locator("[data-todo-status]")
    ).toHaveAttribute("data-todo-status", "review");
  });

  test("the sidebar reaches every dashboard page and has no Workspace button", async ({
    page,
  }) => {
    mockOnly();
    await page.goto("/log");
    for (const [link, heading, path] of [
      ["Chains", "Chains", "/chains"],
      ["People", "People", "/people"],
      ["Triggers", "Triggers", "/triggers"],
      ["Sources", "Sources", "/sources"],
    ] as const) {
      await nav(page).getByRole("link", { name: link }).click();
      await expect(dashboardHeading(page, heading)).toBeVisible();
      await expect(page).toHaveURL((url) => url.pathname === path);
    }
    await nav(page).getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/settings/general");
    await page.goto("/log");
    await expect(
      nav(page).getByRole("link", { name: "Workspace" })
    ).toHaveCount(0);
  });

  test("the dashboard's settings pages open on the old Workspace paths", async ({
    page,
  }) => {
    mockOnly();
    for (const path of [
      "/settings/members",
      "/settings/profile",
      "/settings/api-keys",
    ]) {
      await page.goto(path);
      await expect(page, path).toHaveURL((url) => url.pathname === path);
      await expect(
        page.getByRole("navigation", { name: "Settings" }),
        path
      ).toBeVisible({ timeout: LOADED });
    }
  });

  test("on a phone the sidebar opens from the menu button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/log");
    await page.getByRole("button", { name: "Toggle sidebar" }).click();
    await nav(page).getByRole("link", { name: "Chains" }).click();
    await expect(dashboardHeading(page, "Chains")).toBeVisible();
    await expect(nav(page)).toBeHidden();
  });

  test("on a phone the Log and an open event fit the screen", async ({
    page,
  }) => {
    mockOnly();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/log");
    await expect(dashboardHeading(page, "Log")).toBeVisible({
      timeout: LOADED,
    });
    await page.locator("main button[aria-expanded]").nth(1).click();
    await expect(
      page.getByRole("complementary", { name: "Event" })
    ).toBeVisible();
    const overflow = await page.locator("main").evaluate((main) => ({
      controls: [...main.querySelectorAll("button, input")]
        .filter((element) => element.getBoundingClientRect().right > innerWidth)
        .map((element) => element.outerHTML.slice(0, 80)),
      clippedRows: [
        ...main.querySelectorAll("button[aria-expanded] > div:nth-child(3)"),
      ]
        .filter((summary) => summary.scrollWidth > summary.clientWidth + 1)
        .map((summary) => summary.textContent),
      clippedPane: [...main.querySelectorAll("aside[aria-label=Event] *")]
        .filter((element) => element.getBoundingClientRect().right > innerWidth)
        .map((element) => element.outerHTML.slice(0, 80)),
    }));
    expect(overflow).toEqual({
      controls: [],
      clippedRows: [],
      clippedPane: [],
    });
  });
});
