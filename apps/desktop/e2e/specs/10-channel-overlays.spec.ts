import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import { captureNativeWindow } from "../native-window";

for (const colorScheme of ["dark", "light"] as const) {
  test(`workspace menu hands off to Browse and Create without residual overlays in ${colorScheme}`, async ({
    browser,
  }) => {
    const desktop = await launchDesktop();
    const { window } = desktop;
    try {
      await window.emulateMedia({ colorScheme });
      await signInDesktop(desktop, browser);
      await window.goto("app://avazal/chat");
      const sidebar = window.locator("[data-design=chat-sidebar]");
      await expect(sidebar).toBeVisible();
      const outside = await sidebar.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return { x: box.x + 4, y: box.bottom - 80 };
      });
      const baseline = process.env.E2E_DESKTOP_VISIBLE
        ? await captureNativeWindow(
            desktop,
            test.info().outputPath("native-before.png"),
            [outside]
          )
        : null;
      for (let attempt = 0; attempt < 3; attempt++) {
        await window.locator("[data-design=workspace-menu-trigger]").click();
        const menu = window.getByRole("menu");
        await expect(menu).toBeVisible();
        if (baseline !== null) {
          const pixels = await captureNativeWindow(
            desktop,
            test.info().outputPath(`native-menu-${attempt}.png`),
            [outside]
          );
          expect(pixels).toEqual(baseline);
        }
        await menu
          .getByRole("menuitem", { name: "Browse channels", exact: true })
          .click();
        const browse = window.getByRole("dialog", {
          name: "Browse channels",
          exact: true,
        });
        await expect(browse).toBeVisible();
        await expect(menu).toHaveCount(0);
        await expect(browse.getByRole("combobox")).toBeFocused();
        await browse
          .getByRole("button", { name: "Create channel", exact: true })
          .click();
        const create = window.getByRole("dialog", {
          name: "Create a channel",
          exact: true,
        });
        await expect(create).toBeVisible();
        await expect(browse).toHaveCount(0);
        await expect(create.getByLabel("Name", { exact: true })).toBeFocused();
        await window.keyboard.press("Escape");
        await expect(window.getByRole("dialog")).toHaveCount(0);
        await expect(window.locator("[data-slot=dialog-overlay]")).toHaveCount(
          0
        );
        await expect(
          window.locator("[data-design=workspace-menu-trigger]")
        ).toBeFocused();
        if (baseline !== null) {
          const closedAt = Date.now();
          await expect
            .poll(
              () =>
                captureNativeWindow(
                  desktop,
                  test.info().outputPath(`native-after-${attempt}.png`),
                  [outside]
                ),
              { timeout: 500, intervals: [16, 32, 50] }
            )
            .toEqual(baseline);
          await test.info().attach(`native-close-${attempt}-ms`, {
            body: String(Date.now() - closedAt),
            contentType: "text/plain",
          });
        }
      }
      if (!process.env.E2E_DESKTOP_VISIBLE) {
        expect(await desktop.focusEvents()).toEqual([]);
      }
    } finally {
      await window.screenshot({ path: test.info().outputPath("electron.png") });
      await desktop.app.close();
    }
  });
}
