import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

let desktop: Desktop;

test.beforeEach(async ({ browser }) => {
  desktop = await launchDesktop();
  await signInDesktop(desktop, browser);
});

test.afterEach(async () => {
  await desktop.app.close();
});

test("downloads save straight to Downloads under their own name", async () => {
  const downloads = mkdtempSync(join(tmpdir(), "avazal-downloads-"));
  await desktop.app.evaluate(({ app }, dir) => {
    app.setPath("downloads", dir);
    app.on("browser-window-created", () => {
      throw new Error("a save dialog opened");
    });
  }, downloads);
  const download = () =>
    desktop.window.evaluate(() => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob(["png"], { type: "image/png" }));
      link.download = "image.png";
      link.click();
    });
  await download();
  await expect(desktop.window.getByText("image.png")).toBeVisible();
  await download();
  await expect(desktop.window.getByText("image (1).png")).toBeVisible();
  await expect
    .poll(() => readdirSync(downloads).sort())
    .toEqual(["image (1).png", "image.png"]);
  await expect(
    desktop.window.getByRole("button", { name: "Show in Finder" }).first()
  ).toBeVisible();
  await desktop.window.screenshot({
    path: join(test.info().outputDir, "download-toast.png"),
  });
});
