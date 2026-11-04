import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const CONVERSATION_URL = /conversation=/;
const ONE_LINE_ROW = 52;
const GROUP_FIRST_ROW = 46;

let desktop: Desktop;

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
    const sidebar = window.locator("[data-design=chat-sidebar]");
    const channel = sidebar.getByText("general", { exact: true });
    await channel.click();
    await expect(window).toHaveURL(CONVERSATION_URL);
    const rows = window.locator("[data-message]");
    await expect(rows.first()).toBeVisible();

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
}
