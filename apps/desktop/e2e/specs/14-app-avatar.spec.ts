import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";

test("billing app avatars stay inside the message gutter", async ({
  browser,
}) => {
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    const { window } = desktop;
    await window.goto("app://avazal/chat");
    await window
      .locator('[data-design="chat-sidebar"]')
      .getByText("billing-approvals", { exact: true })
      .click();
    const row = window
      .locator("[data-message]", { hasText: "Refund request" })
      .first();
    await expect(
      row.getByRole("button", { name: "Approve refund", exact: true })
    ).toBeVisible();
    const avatar = row.locator(":scope > :first-child");
    await expect(avatar).not.toContainText(":autumn:");
    expect(
      await avatar.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          overflow: element.scrollWidth - element.clientWidth,
        };
      })
    ).toEqual({ width: 36, height: 36, overflow: 0 });
    await row.scrollIntoViewIfNeeded();
    await window.screenshot({
      path: test.info().outputPath("billing-desktop.png"),
    });
  } finally {
    await desktop.app.close();
  }
});
