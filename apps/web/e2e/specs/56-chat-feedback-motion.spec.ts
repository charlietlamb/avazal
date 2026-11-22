import { expect, type Locator, type Page, test } from "@playwright/test";
import { message, openChat, sidebarLink } from "../chat";
import { toasts } from "../support";

const SHOTS = process.env.E2E_SHOT_DIR;
const TOOLTIP_DELAY = 800;
const ROCKET = /^🚀/;

test.use({
  contextOptions: { reducedMotion: "no-preference" },
  reducedMotion: "no-preference",
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "avazalDesktop", {
      value: { invoke: () => Promise.resolve(), on: () => () => undefined },
    });
  });
});

const shoot = async (page: Page, name: string) => {
  if (SHOTS) {
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
};

const recordTabTransitions = (page: Page) =>
  page.evaluate(() => {
    const runs: string[] = [];
    Object.assign(window, { tabTransitions: runs });
    document.addEventListener("transitionrun", (event) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.matches("[data-tab-id]")
      ) {
        runs.push(`${event.target.dataset.tabId} ${event.propertyName}`);
      }
    });
  });

const takeTabTransitions = (page: Page) =>
  page.evaluate(() => {
    const runs = (window as unknown as { tabTransitions: string[] })
      .tabTransitions;
    return runs.splice(0);
  });

const reactionTooltip = (page: Page) =>
  page
    .locator("div")
    .filter({ hasText: "Add reaction", has: page.locator("kbd") })
    .last();

const reactButton = (row: Locator) =>
  row.locator("[data-hover-bar]").getByRole("button", { name: "Add reaction" });

const openPicker = async (page: Page, row: Locator) => {
  await row.hover();
  await reactButton(row).click();
  await expect(
    page.getByRole("textbox", { name: "Search emoji" })
  ).toBeFocused();
};

const stripTab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Open tabs" })
    .locator("[data-tab-id]")
    .filter({ hasText: name });

const isActive = (tab: Locator) => tab.locator('[aria-current="page"]');

test("activating a tab changes its background in the same frame", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  const design = stripTab(page, "design");
  const notifications = stripTab(page, "Notifications");
  await expect(isActive(design)).toBeVisible();
  await recordTabTransitions(page);

  await notifications.hover();
  await expect.poll(() => takeTabTransitions(page)).not.toEqual([]);
  await shoot(page, "tab-hover");
  await notifications.click();
  await expect(isActive(notifications)).toBeVisible();
  await page.waitForTimeout(40);
  await shoot(page, "tab-activated-by-click");
  await page.mouse.move(720, 600);
  await page.waitForTimeout(300);
  expect(await takeTabTransitions(page)).toEqual([]);

  await design.locator("[data-tab-link]").focus();
  await page.keyboard.press("Enter");
  await expect(isActive(design)).toBeVisible();
  await page.waitForTimeout(40);
  await shoot(page, "tab-activated-by-keyboard");
  await page.waitForTimeout(300);
  expect(await takeTabTransitions(page)).toEqual([]);
});

test("the reaction tooltip stays shut after the picker closes until the pointer comes back", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  const notes = message(page, "Call notes attached");
  const trigger = reactButton(notes);

  await openPicker(page, notes);
  await page.getByRole("textbox", { name: "Search emoji" }).fill("rocket");
  await page.keyboard.press("Enter");
  const rocket = notes.getByRole("button", { name: ROCKET });
  await expect(rocket).toHaveAttribute("aria-pressed", "true");
  await expect(trigger).toBeFocused();
  await page.waitForTimeout(TOOLTIP_DELAY);
  await shoot(page, "reaction-after-pick");
  await expect(reactionTooltip(page)).toHaveCount(0);

  await openPicker(page, notes);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.waitForTimeout(TOOLTIP_DELAY);
  await shoot(page, "reaction-after-escape");
  await expect(reactionTooltip(page)).toHaveCount(0);

  await notes.hover({ position: { x: 40, y: 10 } });
  await trigger.hover();
  await expect(reactionTooltip(page)).toBeVisible();
  await shoot(page, "reaction-tooltip-on-return");

  await rocket.click();
  await expect(rocket).toHaveCount(0);
});

test("a toast sits above the composer's Send button", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await openChat(page);
  await sidebarLink(page, "design").click();
  const send = page.getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeVisible();
  await page.route("**/reactions**", (route) =>
    route.fulfill({ status: 500, body: "{}" })
  );
  const notes = message(page, "Call notes attached");
  await openPicker(page, notes);
  await page.getByRole("textbox", { name: "Search emoji" }).fill("eyes");
  await page.getByRole("button", { name: ":eyes:" }).first().click();
  const toast = toasts(page).first();
  await expect(toast).toBeVisible();
  await page.waitForTimeout(500);
  await shoot(page, "toast-over-composer");
  const toastBox = await toast.boundingBox();
  const sendBox = await send.boundingBox();
  expect(toastBox).not.toBeNull();
  expect(sendBox).not.toBeNull();
  expect((toastBox?.y ?? 0) + (toastBox?.height ?? 0)).toBeLessThan(
    sendBox?.y ?? 0
  );
});
