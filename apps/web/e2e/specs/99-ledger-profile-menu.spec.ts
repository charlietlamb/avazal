import { expect, type Page, test } from "@playwright/test";

const PROFILE_MENU = /^Profile menu for /;
const COMMAND_MENU = /^Command menu/;
const SIGN_OUT = /^Sign out /;

const SWITCH_ACCOUNT = "Switch account";
const OWNER_EMAIL = "charlie@avazal.test";
const GOOGLE_AUTHORIZE = /^https:\/\/accounts\.google\.com\//;
const SELECT_ACCOUNT = /prompt=select_account/;

const openProfileMenu = async (page: Page) => {
  const trigger = page.getByRole("button", { name: PROFILE_MENU });
  await trigger.click();
  return page.getByRole("menu");
};

const focusProfileTrigger = async (page: Page) => {
  await page.goto("/log");
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
  const trigger = page.getByRole("button", { name: PROFILE_MENU });
  await trigger.focus();
  await expect(trigger).toBeFocused();
  return trigger;
};

const openAccounts = async (page: Page) => {
  const accounts = page.locator("[data-design=accounts-menu]");
  await expect(async () => {
    if (!(await accounts.isVisible())) {
      const menu = await openProfileMenu(page);
      await menu
        .getByRole("menuitem", { name: SWITCH_ACCOUNT })
        .click({ timeout: 2000 });
    }
    await expect(accounts).toBeVisible({ timeout: 1000 });
  }).toPass();
  await accounts.evaluate((element) =>
    Promise.all(
      element.getAnimations({ subtree: true }).map((motion) => motion.finished)
    )
  );
  return accounts;
};

const activeEmail = (page: Page) =>
  page.evaluate(() =>
    fetch("/api/auth/get-session")
      .then((response) => response.json())
      .then((body: { user: { email: string } }) => body.user.email)
  );

const addSecondAccount = async (page: Page) => {
  const second = {
    name: "Riley Second",
    email: `second.${Date.now()}@personal.example`,
    password: "correct-horse-battery-staple",
  };
  const status = await page.evaluate(
    (account) =>
      fetch("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(account),
      }).then((response) => response.status),
    second
  );
  expect(status).toBe(200);
  const restored = await page.evaluate(async (email) => {
    const sessions: { session: { token: string }; user: { email: string } }[] =
      await fetch("/api/auth/multi-session/list-device-sessions").then(
        (response) => response.json()
      );
    const owner = sessions.find((entry) => entry.user.email === email);
    return fetch("/api/auth/multi-session/set-active", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionToken: owner?.session.token }),
    }).then((response) => response.status);
  }, OWNER_EMAIL);
  expect(restored).toBe(200);
  return second.email;
};

const switchTo = async (page: Page, email: string) => {
  const accounts = await openAccounts(page);
  const navigation = page.waitForEvent("framenavigated", {
    predicate: (frame) => frame === page.mainFrame(),
  });
  await accounts.getByRole("menuitem").filter({ hasText: email }).click();
  await navigation;
  await expect.poll(() => activeEmail(page)).toBe(email);
};

test("opens Ledger profile actions with keyboard navigation", async ({
  page,
}, testInfo) => {
  const trigger = await focusProfileTrigger(page);
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveCount(5);
  await expect(menu.getByRole("menuitem", { name: SIGN_OUT })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("profile-menu-desktop.png"),
  });

  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(menu).toBeHidden();

  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "Edit profile" })
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Settings" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: COMMAND_MENU })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Command menu" })
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Search commands" })
  ).toBeFocused();
  await page.keyboard.press("Escape");

  const profileMenu = await openProfileMenu(page);
  await profileMenu.getByRole("menuitem", { name: "Edit profile" }).click();
  await expect(page).toHaveURL("/settings/profile");
});

test("keeps the profile menu reachable on narrow screens and opens Settings", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/log");
  const sidebar = page.getByRole("button", { name: "Toggle sidebar" });
  await sidebar.click();
  const menu = await openProfileMenu(page);
  await expect(menu).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: testInfo.outputPath("profile-menu-narrow.png"),
  });
  await menu.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL("/settings/general");
  await expect(sidebar).toHaveAttribute("aria-pressed", "false");
});

test("signs the current account out through the existing dashboard flow", async ({
  page,
}) => {
  await page.context().clearCookies();
  const signedIn = await page.request.post("/api/dev/sign-in");
  expect(signedIn.ok()).toBe(true);
  await page.goto("/log");
  const menu = await openProfileMenu(page);
  const navigation = page.waitForEvent("framenavigated", {
    predicate: (frame) => frame === page.mainFrame(),
  });
  await menu.getByRole("menuitem", { name: SIGN_OUT }).click();
  await navigation;
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: PROFILE_MENU })).toHaveCount(0);
});

test("opens Switch account from the keyboard and returns focus on Escape", async ({
  page,
}) => {
  const trigger = await focusProfileTrigger(page);
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu").first();
  const switchAccount = menu.getByRole("menuitem", { name: SWITCH_ACCOUNT });
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(switchAccount).toBeFocused();
  await page.keyboard.press("ArrowRight");
  const accounts = page.locator("[data-design=accounts-menu]");
  await expect(accounts).toBeVisible();
  await expect(
    accounts.getByRole("menuitem").filter({ hasText: OWNER_EMAIL })
  ).toBeFocused();
  await expect(accounts.getByLabel("Signed in")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(accounts).toBeHidden();
  await expect(switchAccount).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("switches between two signed-in accounts", async ({ page }) => {
  await page.goto("/log");
  const second = await addSecondAccount(page);
  await page.goto("/log");
  const accounts = await openAccounts(page);
  await expect(accounts.getByText(OWNER_EMAIL)).toBeVisible();
  await expect(accounts.getByText(second)).toBeVisible();
  await expect(accounts.getByLabel("Signed in")).toHaveCount(1);

  await switchTo(page, second);
  await page.goto("/log");
  await switchTo(page, OWNER_EMAIL);
});

test("Add account asks Google which account to use", async ({ page }) => {
  await page.goto("/log");
  await page.route(GOOGLE_AUTHORIZE, (route) =>
    route.fulfill({ body: "google", contentType: "text/plain" })
  );
  const accounts = await openAccounts(page);
  await accounts.getByRole("menuitem", { name: "Add account" }).click();
  await page.waitForURL(GOOGLE_AUTHORIZE);
  expect(page.url()).toMatch(SELECT_ACCOUNT);
});

for (const colorScheme of ["dark", "light"] as const) {
  for (const width of [1280, 320]) {
    test(`shows the account submenu at ${width}px in ${colorScheme}`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 720 });
      await page.goto("/log");
      const second = await addSecondAccount(page);
      await page.goto("/log");
      if (width < 768) {
        await page.getByRole("button", { name: "Toggle sidebar" }).click();
      }
      const accounts = await openAccounts(page);
      await expect(accounts.getByText(second)).toBeVisible();
      await expect(accounts).toBeInViewport({ ratio: 1 });
      await page.screenshot({
        path: testInfo.outputPath(`switch-account-${width}-${colorScheme}.png`),
      });
    });
  }
}
