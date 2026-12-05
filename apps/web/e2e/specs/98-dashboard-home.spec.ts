import { expect, type Locator, type Page, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;

const SIGN_IN_FAILED = /sign-in didn.t finish/i;

const AUTH_MUTATION = /\/api\/auth\/(?:multi-session\/revoke|sign-out)(?:\?|$)/;
const FOCUS_RING = /0px 0px 0px 2px inset/;
const SIGN_OUT_RECOVERY = /Couldn't sign out|Signing out…/;

const AVATAR = "[data-slot=filter-icon] > *";

const dashboardHeading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });

const nav = (page: Page) => page.getByRole("navigation", { name: "Dashboard" });

const tabTo = async (page: Page, target: Locator) => {
  for (let tab = 0; tab < 24; tab++) {
    await page.keyboard.press("Tab");
    if (
      await target.evaluate((element) => element === document.activeElement)
    ) {
      break;
    }
  }
  await expect(target).toBeFocused();
};

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("/ is the landing page", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Use test org" })
    ).toBeVisible({ timeout: LOADED });
    await expect(nav(page)).toHaveCount(0);
  });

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

  test("/ is the dashboard's Events log", async ({ page }) => {
    await page.goto("/");
    await expect(dashboardHeading(page, "Log")).toBeVisible({
      timeout: LOADED,
    });
    await expect(page).toHaveURL((url) => url.pathname === "/");
  });

  test("a sign-in error on / is shown and cleared even with a live session", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(dashboardHeading(page, "Log")).toBeVisible({
      timeout: LOADED,
    });
    await page.goto("/?error=state_mismatch");
    await expect(page.getByText(SIGN_IN_FAILED)).toBeVisible({
      timeout: LOADED,
    });
    await expect(page).toHaveURL(
      (url) => !url.searchParams.has("error") && url.pathname === "/"
    );
  });

  test("the user menu opens the profile and signs out", async ({ page }) => {
    await page.goto("/");
    const user = nav(page).getByRole("button", { name: "Charlie Lamb" });
    await user.click({ timeout: LOADED });
    await page.getByRole("menuitem", { name: "Profile" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/settings/profile");
    await page.goto("/");
    await nav(page).getByRole("button", { name: "Charlie Lamb" }).click({
      timeout: LOADED,
    });
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(
      page.getByRole("button", { name: "Use test org" })
    ).toBeVisible({ timeout: LOADED });
  });

  test("failed sign-out is announced and can be retried from the narrow drawer", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const log = dashboardHeading(page, "Log");
    await expect(log).toBeVisible({ timeout: LOADED });
    await page.locator("main button[aria-expanded]").nth(1).click();
    const event = page.getByRole("complementary", { name: "Event" });
    await expect(event).toBeVisible();

    const release = Promise.withResolvers<void>();
    let attempts = 0;
    await page.route(AUTH_MUTATION, async (route) => {
      attempts++;
      if (attempts === 3) {
        await release.promise;
      }
      await route.fulfill({ status: 503, json: { message: "Unavailable" } });
    });

    const toggle = page.getByRole("button", { name: "Toggle sidebar" });
    const user = page.getByRole("button", { name: "Charlie Lamb" });
    await toggle.click();
    await user.click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    const recovery = page
      .getByRole("alert")
      .filter({ hasText: SIGN_OUT_RECOVERY });
    const retry = recovery.getByRole("button", { name: "Retry", exact: true });
    await expect(recovery).toContainText("Couldn't sign out");
    await expect(retry).toBeInViewport({ ratio: 1 });
    await retry.click({ trial: true });
    await expect(event).toBeVisible();
    await expect(log).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === "/");

    await page.emulateMedia({ forcedColors: "active" });
    await expect(retry).toHaveCSS("outline-style", "none");
    await tabTo(page, retry);
    await expect(retry).toHaveCSS("outline-style", "solid");
    await expect(retry).toHaveCSS("outline-width", "2px");
    await page.keyboard.press("Enter");
    await expect.poll(() => attempts).toBe(2);
    await expect(retry).toBeFocused();
    await expect(recovery).toContainText("Couldn't sign out");
    try {
      await page.keyboard.press("Enter");
      await expect.poll(() => attempts).toBe(3);
      await expect(recovery).toContainText("Signing out…");
      await expect(retry).toBeFocused();
      await expect(retry).toBeDisabled();
      await toggle.click();
      await user.click();
      await page
        .getByRole("menuitem", { name: "Settings", exact: true })
        .click();
      await expect(page).toHaveURL(
        (url) => url.pathname === "/settings/general"
      );
      await toggle.click();
      await user.click();
      await expect(
        page.getByRole("menuitem", { name: "Sign out" })
      ).toBeDisabled();
      await page.getByRole("menuitem", { name: "Profile" }).click();
      await expect(dashboardHeading(page, "Profile")).toBeVisible();
    } finally {
      release.resolve();
    }

    await expect(recovery).toContainText("Couldn't sign out");
    await expect(retry).toBeInViewport({ ratio: 1 });
    expect(attempts).toBe(3);
    await page.unroute(AUTH_MUTATION);
    await retry.click();
    await expect(
      page.getByRole("button", { name: "Use test org" })
    ).toBeVisible({ timeout: LOADED });
  });

  test("Settings in the user menu closes the narrow Settings drawer", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/settings/profile");
    await expect(dashboardHeading(page, "Profile")).toBeVisible({
      timeout: LOADED,
    });
    const settings = page.getByRole("navigation", { name: "Settings" });
    for (const from of ["/settings/profile", "/settings/general"]) {
      await expect(page).toHaveURL((url) => url.pathname === from);
      await page.getByRole("button", { name: "Toggle sidebar" }).click();
      await settings.getByRole("button", { name: "Charlie Lamb" }).click();
      await page
        .getByRole("menuitem", { name: "Settings", exact: true })
        .click();
      await expect(page).toHaveURL(
        (url) => url.pathname === "/settings/general"
      );
      await expect(settings).toBeHidden();
    }
  });

  test("the user-menu trigger has a visible keyboard focus ring", async ({
    page,
  }) => {
    await page.goto("/");
    const user = nav(page).getByRole("button", { name: "Charlie Lamb" });
    await expect(user).toBeVisible({ timeout: LOADED });
    await tabTo(page, user);
    await expect(user).toHaveCSS("box-shadow", FOCUS_RING);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Profile" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(user).toBeFocused();
    await expect(user).toHaveCSS("box-shadow", FOCUS_RING);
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

  test("the sidebar reaches every dashboard page and the Workspace", async ({
    page,
  }) => {
    await page.goto("/");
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
    await page.goto("/");
    await nav(page).getByRole("link", { name: "Workspace" }).click();
    await expect(page.locator("[data-design=sidebar]")).toBeVisible({
      timeout: LOADED,
    });
    await expect(page).toHaveURL((url) => url.pathname === "/w");
  });

  test("the dashboard's settings pages open on the old Workspace paths", async ({
    page,
  }) => {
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
    await page.goto("/");
    await page.getByRole("button", { name: "Toggle sidebar" }).click();
    await nav(page).getByRole("link", { name: "Chains" }).click();
    await expect(dashboardHeading(page, "Chains")).toBeVisible();
    await expect(nav(page)).toBeHidden();
  });

  test("on a phone the Log and an open event fit the screen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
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
