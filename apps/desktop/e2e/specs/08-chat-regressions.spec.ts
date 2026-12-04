import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";
import { captureNativeWindow } from "../native-window";

const DARK_DIALOG_RGB = [28, 28, 30] as const;
const STALE_WORKSPACE = /chws_removed|chcv_removed/;

let desktop: Desktop;

test.beforeEach(async ({ browser }) => {
  desktop = await launchDesktop();
  await desktop.window.emulateMedia({ colorScheme: "dark" });
  await desktop.app.context().tracing.start({
    screenshots: !process.env.E2E_DESKTOP_VISIBLE,
    snapshots: true,
  });
  await signInDesktop(desktop, browser);
  await desktop.window.goto("app://avazal/chat");
  await expect(
    desktop.window.locator("[data-design=chat-sidebar]")
  ).toBeVisible();
});

test.afterEach(async () => {
  const info = test.info();
  try {
    await desktop.window.screenshot({ path: info.outputPath("electron.png") });
    await desktop.app
      .context()
      .tracing.stop({ path: info.outputPath("trace.zip") });
    if (!process.env.E2E_DESKTOP_VISIBLE) {
      expect(await desktop.focusEvents()).toEqual([]);
    }
  } finally {
    await desktop.app.close();
  }
});

test("Channels plus opens Create channel on the first click and reopens cleanly", async () => {
  const { window } = desktop;
  for (let attempt = 0; attempt < 3; attempt++) {
    await window
      .getByRole("button", { name: "Add channels", exact: true })
      .click();
    const dialog = window.getByRole("dialog", {
      name: "Create a channel",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await expect(window.getByRole("menu")).toHaveCount(0);
    await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
    await expect(dialog).toHaveCSS(
      "background-color",
      `rgb(${DARK_DIALOG_RGB.join(", ")})`
    );
    if (
      process.env.E2E_DESKTOP_VISIBLE &&
      process.env.E2E_DESKTOP_DISPLAY !== "headless"
    ) {
      const points = await dialog.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return [
          { x: box.x + 12, y: box.y + 12 },
          { x: box.right - 12, y: box.y + 12 },
          { x: box.x + 12, y: box.bottom - 12 },
          { x: box.right - 12, y: box.bottom - 12 },
        ];
      });
      const pixels = await captureNativeWindow(
        desktop,
        test.info().outputPath(`native-dialog-${attempt}.png`),
        points
      );
      expect(pixels).toEqual(points.map(() => [...DARK_DIALOG_RGB, 255]));
      expect(
        await desktop.app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]?.isVisible()
        )
      ).toBe(true);
    }
    await dialog.getByLabel("Name", { exact: true }).fill("regression-channel");
    await expect(dialog.getByRole("button", { name: "Next" })).toBeEnabled();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(window.locator("[data-slot=dialog-overlay]")).toHaveCount(0);
  }
});

test("restored tabs discard disconnected workspaces and keep connected channels", async () => {
  const { window } = desktop;
  await window
    .locator("[data-design=chat-sidebar]")
    .getByText("design", { exact: true })
    .click();
  await expect(
    window
      .locator("[data-design=chat-tab]")
      .getByText("design", { exact: true })
  ).toBeVisible();
  await window.evaluate(() => {
    const key = "avazal:tabs:v1";
    const tabs = JSON.parse(localStorage.getItem(key) ?? "[]");
    localStorage.setItem(
      key,
      JSON.stringify([
        ...tabs,
        {
          id: "chcv_removed",
          kind: "chat",
          workspaceId: "chws_removed",
          title: "Disconnected channel",
          glyph: "channel",
          image: null,
        },
      ])
    );
  });
  await window.reload();
  await expect(window.locator("[data-design=chat-sidebar]")).toBeVisible();
  await expect(
    window
      .locator("[data-tab-strip]")
      .getByText("Disconnected channel", { exact: true })
  ).toHaveCount(0);
  await expect(
    window
      .locator("[data-design=chat-tab]")
      .getByText("design", { exact: true })
  ).toBeVisible();
  expect(
    await window.evaluate(() => localStorage.getItem("avazal:tabs:v1"))
  ).not.toContain("chws_removed");
  await window.reload();
  await expect(window.locator("[data-design=chat-sidebar]")).toBeVisible();
  await expect(
    window
      .locator("[data-tab-strip]")
      .getByText("Disconnected channel", { exact: true })
  ).toHaveCount(0);
});

test("an obsolete workspace link recovers to the connected workspace", async () => {
  const { window } = desktop;
  await window.goto(
    "app://avazal/chat?workspace=chws_removed&conversation=chcv_removed"
  );
  await expect(window.locator("[data-design=chat-sidebar]")).toBeVisible();
  await expect(
    window.getByText("Conversation not found", { exact: true })
  ).toHaveCount(0);
  await expect(window).not.toHaveURL(STALE_WORKSPACE);
});
