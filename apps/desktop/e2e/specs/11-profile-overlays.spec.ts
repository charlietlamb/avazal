import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import { recordNativeVideo } from "../native-video";
import { captureNativeWindow } from "../native-window";

for (const colorScheme of ["dark", "light"] as const) {
  test(`profile pane and channel overlays paint through repeated clicks in ${colorScheme}`, async ({
    browser,
  }) => {
    test.skip(!process.env.E2E_DESKTOP_VISIBLE);
    const desktop = await launchDesktop();
    const { window } = desktop;
    const errors: string[] = [];
    let stopRecording: (() => Promise<void>) | undefined;
    window.on("pageerror", (error) => errors.push(error.message));
    try {
      await desktop.app.evaluate(({ app, BrowserWindow, screen }) => {
        app.focus({ steal: true });
        const native = BrowserWindow.getAllWindows()[0];
        native?.webContents.setBackgroundThrottling(true);
        native?.setBounds(screen.getPrimaryDisplay().workArea);
        native?.focus();
      });
      await window.emulateMedia({ colorScheme });
      await signInDesktop(desktop, browser);
      await window.goto("app://avazal/chat");
      const sidebar = window.locator("[data-design=chat-sidebar]");
      await sidebar.getByText("general", { exact: true }).click();
      await window
        .getByRole("link", { name: "Open Tom Becker's profile" })
        .first()
        .click();
      await expect(
        window.getByRole("complementary", { name: "Profile" })
      ).toBeVisible();
      await test.info().attach("gpu", {
        body: JSON.stringify(
          await desktop.app.evaluate(({ app }) => app.getGPUFeatureStatus())
        ),
        contentType: "application/json",
      });
      stopRecording = await recordNativeVideo(
        test.info().outputPath("native.mov")
      );
      for (let attempt = 0; attempt < 8; attempt++) {
        await window
          .getByRole("button", { name: "Add channels", exact: true })
          .click();
        if (process.env.E2E_LEGACY_CHANNEL_MENU) {
          await window
            .getByRole("menuitem", { name: "Create a channel" })
            .click();
        }
        const dialog = window.getByRole("dialog", {
          name: "Create a channel",
          exact: true,
        });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
        await expect(dialog).toHaveCSS("transform", "none");
        const { points, color } = await dialog.evaluate((element) => {
          const box = element.getBoundingClientRect();
          return {
            points: [
              { x: box.x + 16, y: box.y + 16 },
              { x: box.right - 16, y: box.y + 16 },
            ],
            color: getComputedStyle(element)
              .backgroundColor.match(/\d+/g)
              ?.map(Number),
          };
        });
        const pixels = await captureNativeWindow(
          desktop,
          test.info().outputPath(`dialog-${attempt}.png`),
          points
        );
        expect(pixels).toEqual(points.map(() => [...(color ?? []), 255]));
        await dialog.getByLabel("Name", { exact: true }).fill(`qa-${attempt}`);
        await window.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(window.locator("[data-slot=dialog-overlay]")).toHaveCount(
          0
        );
        await expect(
          window.getByRole("complementary", { name: "Profile" })
        ).toBeVisible();
      }
      expect(errors).toEqual([]);
    } finally {
      try {
        await stopRecording?.();
        await window.screenshot({ path: test.info().outputPath("final.png") });
      } finally {
        await desktop.app.close();
      }
    }
  });
}
