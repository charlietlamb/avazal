import { expect, type Page, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const CONVERSATION_URL = /conversation=/;
const ONE_LINE_ROW = 52;
const GROUP_FIRST_ROW = 46;
const PROFILE_LINK = /^Open .+'s profile$/;
const REPLIES = /3 replies/;

let desktop: Desktop;

const openChannel = async (window: Page, name: string) => {
  const sidebar = window.locator("[data-design=chat-sidebar]");
  await sidebar.getByText(name, { exact: true }).click();
  await expect(window).toHaveURL(CONVERSATION_URL);
  const rows = window.locator("[data-message]");
  await expect(rows.first()).toBeVisible();
  return { sidebar, rows };
};

test.beforeEach(async ({ browser }) => {
  desktop = await launchDesktop();
  await signInDesktop(desktop, browser);
  await desktop.window.goto("app://avazal/chat");
  await expect(
    desktop.window.locator("[data-design=chat-sidebar]")
  ).toBeVisible();
});

test.afterEach(async () => {
  await desktop.app.close();
});

for (const theme of ["light", "dark"] as const) {
  test(`chat matches the compact boards · ${theme} @macos`, async () => {
    const { window } = desktop;
    await window.emulateMedia({ colorScheme: theme });
    const { sidebar, rows } = await openChannel(window, "general");

    await expect(rows.first()).toHaveCSS("column-gap", "8px");
    const text = rows.first().locator(".text-message").first();
    await expect(text).toHaveCSS("font-size", "14px");
    await expect(text).toHaveCSS("line-height", "20px");
    await expect(rows.first().locator(".font-semibold").first()).toHaveCSS(
      "font-weight",
      "600"
    );
    await expect(window.locator("[data-message-header]").first()).toHaveCSS(
      "height",
      "20px"
    );
    const avatar = rows
      .getByRole("link", { name: PROFILE_LINK })
      .first()
      .locator("> *")
      .first();
    await expect(avatar).toHaveCSS("width", "32px");
    await expect(avatar).toHaveCSS("height", "32px");
    await expect(avatar).toHaveCSS("border-radius", "8px");
    const drop = await avatar.evaluate((element) => {
      const header = element
        .closest("[data-message]")
        ?.querySelector("[data-message-header]");
      return (
        element.getBoundingClientRect().top -
        (header?.getBoundingClientRect().top ?? 0)
      );
    });
    expect(drop).toBe(1);
    await expect(
      sidebar
        .locator("[data-sidebar=menu-button]")
        .filter({ hasText: "general" })
        .first()
    ).toHaveCSS("height", "26px");
    await expect(window.locator("[data-day-divider]").first()).toHaveCSS(
      "height",
      "32px"
    );
    await expect(window.locator("header.h-11").first()).toHaveCSS(
      "height",
      "44px"
    );
    await expect(window.locator("[data-composer]").first()).toHaveCSS(
      "height",
      "68px"
    );

    const heights = await rows.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().height)
    );
    expect(
      heights.some(
        (height) => height === ONE_LINE_ROW || height === GROUP_FIRST_ROW
      )
    ).toBe(true);

    await window.screenshot({
      path: test.info().outputPath(`compact-${theme}.png`),
    });
  });

  test(`reactions and thread summary match the compact boards · ${theme} @macos`, async () => {
    const { window } = desktop;
    await window.emulateMedia({ colorScheme: theme });
    const { rows } = await openChannel(window, "design");

    await expect(rows.locator("button[aria-pressed]").first()).toHaveCSS(
      "height",
      "22px"
    );
    await expect(
      window.getByRole("button", { name: "Add reaction" }).first()
    ).toHaveCSS("width", "28px");
    await expect(window.getByRole("link", { name: REPLIES })).toHaveCSS(
      "height",
      "22px"
    );

    await window.screenshot({
      path: test.info().outputPath(`compact-design-${theme}.png`),
    });
  });
}
