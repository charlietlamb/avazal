import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";

const APP = process.env.E2E_UPDATE_APP ?? "";
const OLD = process.env.E2E_UPDATE_OLD;
const NEW = process.env.E2E_UPDATE_NEW;
const DOWNLOAD_MS = 180_000;
const RELAUNCH_MS = 120_000;

const REJECTED = process.env.E2E_UPDATE_REJECTED === "1";

test.skip(APP === "", "needs the packaged builds from e2e/update/run.sh");
test.setTimeout(600_000);

const bundleVersion = () =>
  execFileSync(
    "plutil",
    [
      "-extract",
      "CFBundleShortVersionString",
      "raw",
      `${APP}/Contents/Info.plist`,
    ],
    { encoding: "utf8" }
  ).trim();

const relaunched = () => {
  try {
    return execFileSync("pgrep", ["-f", `${APP}/Contents/MacOS/`]).length > 0;
  } catch {
    return false;
  }
};

test("an installed older build downloads the newer release, shows Update and restarts into it @macos", async ({
  browser,
}) => {
  test.skip(REJECTED, "the newer release is signed by another identity");
  const desktop = await launchDesktop(null, APP);
  expect(await desktop.app.evaluate(({ app }) => app.getVersion())).toBe(OLD);
  await signInDesktop(desktop, browser);
  const update = desktop.window.getByRole("button", {
    name: "Restart to update Avazal",
  });
  await expect(update).toBeVisible({ timeout: DOWNLOAD_MS });
  await expect(update).toHaveAttribute(
    "title",
    `Restart to update to Avazal ${NEW}`
  );
  await desktop.window.screenshot({
    path: test.info().outputPath("update-ready.png"),
  });
  const closed = desktop.app.waitForEvent("close");
  await update.click();
  await closed;
  await expect.poll(bundleVersion, { timeout: RELAUNCH_MS }).toBe(NEW);
  await expect.poll(relaunched, { timeout: RELAUNCH_MS }).toBe(true);
});

test("a release macOS refuses to install offers the download instead of a dead restart @macos", async ({
  browser,
}) => {
  test.skip(!REJECTED, "needs E2E_UPDATE_REJECTED=1 in e2e/update/run.sh");
  const desktop = await launchDesktop(null, APP);
  await signInDesktop(desktop, browser);
  const download = desktop.window.getByRole("button", {
    name: "Download the new Avazal",
  });
  await expect(download).toBeVisible({ timeout: DOWNLOAD_MS });
  await expect(download).toHaveAttribute(
    "title",
    `Download Avazal ${NEW} and replace this version in Applications`
  );
  await expect(
    desktop.window.getByRole("button", { name: "Restart to update Avazal" })
  ).toHaveCount(0);
  await desktop.window.screenshot({
    path: test.info().outputPath("update-rejected.png"),
  });
  expect(bundleVersion()).toBe(OLD);
  await desktop.app.close();
});
