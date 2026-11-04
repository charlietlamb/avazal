import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import { captureNativeWindow } from "../native-window";

test("message text remains painted while moving across message actions", async ({
  browser,
}) => {
  test.skip(
    !process.env.E2E_DESKTOP_VISIBLE,
    "Requires a separate native desktop session"
  );
  const desktop = await launchDesktop();
  try {
    await desktop.app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setBounds({
        x: 0,
        y: 30,
        width: 1920,
        height: 1040,
      });
    });
    await desktop.window.emulateMedia({ colorScheme: "dark" });
    await signInDesktop(desktop, browser);
    const { window } = desktop;
    await window.goto("app://avazal/chat");

    await window
      .locator('[data-design="chat-sidebar"]')
      .getByText("general", { exact: true })
      .click();
    const rows = window.locator("[data-message]");
    await expect(rows.first()).toBeVisible();
    const composer = window.locator('[contenteditable="true"]').last();
    for (let index = 0; index < 12; index++) {
      const text = `Native paint probe ${index}: this message must remain visible.`;
      await composer.fill(text);
      await composer.press("Enter");
      await expect(rows.filter({ hasText: text }).first()).toBeVisible();
    }
    await window.mouse.move(20, 20);
    const boxes = await rows.evaluateAll((elements) =>
      elements.flatMap((element) => {
        const box = element.getBoundingClientRect();
        return box.top > 180 && box.bottom < innerHeight - 120
          ? [
              {
                x: Math.round(box.x + 50),
                y: Math.round(box.y),
                width: 300,
                height: Math.round(box.height),
              },
            ]
          : [];
      })
    );
    expect(boxes.length).toBeGreaterThan(2);
    const before = await rows.allTextContents();
    const baseline = test.info().outputPath("baseline.png");
    await captureNativeWindow(desktop, baseline, []);
    const cdp = await window.context().newCDPSession(window);
    const tree = new Promise((resolve) =>
      cdp.once("LayerTree.layerTreeDidChange", resolve)
    );
    await cdp.send("LayerTree.enable");
    await window.mouse.move(700, 400);
    await test.info().attach("layers", {
      body: JSON.stringify(await tree),
      contentType: "application/json",
    });
    const environment = await desktop.app.evaluate(async ({ app, screen }) => ({
      versions: process.versions,
      gpu: await app.getGPUInfo("complete").catch(String),
      features: app.getGPUFeatureStatus(),
      displays: screen.getAllDisplays(),
    }));
    await test.info().attach("environment", {
      body: JSON.stringify(environment, null, 2),
      contentType: "application/json",
    });
    for (let frame = 0; frame < 24; frame++) {
      const box = boxes[frame % boxes.length];
      if (box === undefined) {
        throw new Error("Missing message rectangle");
      }
      await window.mouse.move(box.x + 600, box.y + box.height / 2);
      const screenshot = test.info().outputPath(`hover-${frame}.png`);
      await captureNativeWindow(desktop, screenshot, []);
      const width = await window.evaluate(() => innerWidth);
      const ratios = await desktop.app.evaluate(
        ({ nativeImage }, args) => {
          const counts = (path: string) => {
            const image = nativeImage.createFromPath(path);
            const size = image.getSize();
            const scale = size.width / args.width;
            const bitmap = image.toBitmap();
            return args.boxes.map((rect) => {
              let bright = 0;
              for (
                let y = Math.ceil(rect.y * scale);
                y < Math.floor((rect.y + rect.height) * scale);
                y++
              ) {
                for (
                  let x = Math.ceil(rect.x * scale);
                  x < Math.floor((rect.x + rect.width) * scale);
                  x++
                ) {
                  const offset = (y * size.width + x) * 4;
                  if (
                    Math.min(
                      bitmap[offset] ?? 0,
                      bitmap[offset + 1] ?? 0,
                      bitmap[offset + 2] ?? 0
                    ) > 100
                  ) {
                    bright++;
                  }
                }
              }
              return bright;
            });
          };
          const original = counts(args.baseline);
          if (original.some((count) => count < 100)) {
            throw new Error(
              "Message text is already missing in the native baseline"
            );
          }
          return counts(args.screenshot).map(
            (value, index) => value / Math.max(1, original[index] ?? 0)
          );
        },
        { baseline, screenshot, width, boxes }
      );
      await test.info().attach(`paint-${frame}`, {
        body: JSON.stringify(ratios),
        contentType: "application/json",
      });
      await expect(rows).toContainText(before);
      for (const ratio of ratios) {
        expect(ratio).toBeGreaterThan(0.9);
      }
    }
  } finally {
    await desktop.app.close();
  }
});
