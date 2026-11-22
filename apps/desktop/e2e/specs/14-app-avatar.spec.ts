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
    await expect(avatar).not.toContainText(":brindle:");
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

test("app avatars and names open the app's profile", async ({ browser }) => {
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    const { window } = desktop;
    const sidebar = window.locator('[data-design="chat-sidebar"]');
    const profile = window.getByRole("complementary", { name: "Profile" });
    const expectApp = async (name: string) => {
      await expect(profile.getByText(name, { exact: true })).toBeVisible();
      await expect(profile.getByText("APP", { exact: true })).toBeVisible();
      await expect(
        profile.getByRole("button", { name: "Message" })
      ).toHaveCount(0);
    };
    await window.goto("app://avazal/chat");
    await sidebar.getByText("billing-approvals", { exact: true }).click();
    await window
      .locator("[data-message]", { hasText: "Refund request" })
      .first()
      .getByRole("link", { name: "Open Brindle Billing's profile" })
      .click();
    await expectApp("Brindle Billing");
    await sidebar.getByText("eng", { exact: true }).click();
    await window
      .locator("[data-message]", {
        hasText: "Resolved: server RevenueCat sync",
      })
      .first()
      .getByRole("link", { name: "Lookout", exact: true })
      .click();
    await expectApp("Lookout");
  } finally {
    await desktop.app.close();
  }
});
