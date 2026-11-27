import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const DRAFTS = /folder=drafts/;
const CALENDAR = /\/calendar/;
const CONVERSATION = /conversation=/;
let desktop: Desktop;

test.beforeEach(async ({ browser }) => {
  desktop = await launchDesktop();
  await signInDesktop(desktop, browser);
});

test.afterEach(async () => desktop.app.close());

test("switching and closing mixed tabs selects the neighbour every time", async () => {
  const { window } = desktop;
  await window.goto("app://avazal/chat");
  await window
    .locator('[data-design="chat-sidebar"]')
    .getByText("design", { exact: true })
    .click();
  await expect(
    window.getByRole("button", { name: "Close design", exact: true })
  ).toBeVisible();
  await window.goto("app://avazal/?folder=drafts");
  await expect(window.locator('[data-tab-id="drafts"]')).toBeVisible();
  await window.goto("app://avazal/calendar");
  await expect(window.locator('[data-tab-id="calendar"]')).toBeVisible();
  await window
    .locator("[data-tab-id]")
    .getByRole("link", { name: "design", exact: true })
    .click();
  await expect(window).toHaveURL(CONVERSATION);
  await expect(
    window
      .locator('[data-tab-id] [aria-current="page"]')
      .getByText("design", { exact: true })
  ).toBeVisible();
  await window.keyboard.press("Control+Tab");
  await expect(window).toHaveURL(DRAFTS);
  await expect(
    window.locator('[data-tab-id="drafts"] [aria-current="page"]')
  ).toBeVisible();
  await window.keyboard.press("Control+Shift+Tab");
  await expect(window).toHaveURL(CONVERSATION);
  await expect(
    window
      .locator('[data-tab-id] [aria-current="page"]')
      .getByText("design", { exact: true })
  ).toBeVisible();
  await window.keyboard.press("Meta+w");
  await expect(window).toHaveURL(DRAFTS);
  await expect(
    window.locator('[data-tab-id="drafts"] [aria-current="page"]')
  ).toBeVisible();
  await expect(
    window.getByRole("button", { name: "Close design", exact: true })
  ).toHaveCount(0);
  await window.keyboard.press("Meta+w");
  await expect(window).toHaveURL(CALENDAR);
  await expect(
    window.locator('[data-tab-id="calendar"] [aria-current="page"]')
  ).toBeVisible();
  await window.keyboard.press("Meta+w");
  await expect(window.locator('[data-tab-id="calendar"]')).toHaveCount(0);
  await expect(window).not.toHaveURL(CALENDAR);
  await expect(
    window.locator('[data-tab-id] [aria-current="page"]')
  ).toHaveCount(1);
  expect(
    await desktop.app.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length
    )
  ).toBe(1);
});

test("Command-W advances to the next email tab and leaves an active tab after the last", async () => {
  const { window } = desktop;
  const rows = window.locator("[data-thread]");
  await expect(rows.nth(1)).toBeVisible();
  const ids = await rows.evaluateAll((elements) =>
    elements.slice(0, 2).map((element) => element.getAttribute("data-thread"))
  );
  for (const id of ids) {
    await window.goto(`app://avazal/?thread=${id}`);
    await expect(window.locator(`[data-tab-id="${id}"]`)).toBeVisible();
  }
  await window.locator(`[data-tab-id="${ids[0]}"] a`).click();
  await expect
    .poll(() => new URL(window.url()).searchParams.get("thread"))
    .toBe(ids[0]);
  await window.keyboard.press("Meta+w");
  await expect
    .poll(() => new URL(window.url()).searchParams.get("thread"))
    .toBe(ids[1]);
  await expect(window.locator(`[data-tab-id="${ids[0]}"]`)).toHaveCount(0);
  await window.keyboard.press("Meta+w");
  await expect(
    window.locator('[data-tab-id] [aria-current="page"]')
  ).toHaveCount(1);
  await expect(window.locator(`[data-tab-id="${ids[1]}"]`)).toHaveCount(0);
});

test("Command arrows go back and forward through history", async () => {
  const { window } = desktop;
  await window.goto("app://avazal/?folder=drafts");
  await expect(window.locator('[data-tab-id="drafts"]')).toBeVisible();
  await window.goto("app://avazal/calendar");
  await expect(window.locator('[data-tab-id="calendar"]')).toBeVisible();
  await window.locator('[data-tab-id="drafts"] a').click();
  await expect(window).toHaveURL(DRAFTS);
  await window.locator('[data-tab-id="calendar"] a').click();
  await expect(window).toHaveURL(CALENDAR);
  await window.keyboard.press("Meta+ArrowLeft");
  await expect(window).toHaveURL(DRAFTS);
  await window.keyboard.press("Meta+ArrowRight");
  await expect(window).toHaveURL(CALENDAR);
});
