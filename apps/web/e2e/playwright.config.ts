import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { AUTH_STATE } from "./auth-state";
import { tagFilter } from "./tags";

const webUrl = process.env.E2E_WEB_URL ?? "http://127.0.0.1:3075";

export default defineConfig({
  testDir: "./specs",
  snapshotPathTemplate: "{testDir}/../golden/{arg}{ext}",
  fullyParallel: false,
  workers: 1,
  ...tagFilter([], fileURLToPath(new URL("./quarantine.txt", import.meta.url))),
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup:
    process.env.AVAZAL_PREVIEW === "true" ? undefined : "./global-setup.ts",
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      pathTemplate: "{testDir}/../visual/{arg}-{platform}{ext}",
      animations: "disabled",
      maxDiffPixelRatio: 0.01,
    },
  },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: webUrl,
    viewport: { width: 1440, height: 1000 },
    contextOptions: { reducedMotion: "reduce" },
    launchOptions: {
      args: ["--disable-gpu", "--disable-webgl", "--disable-3d-apis"],
    },
    storageState: AUTH_STATE,
    trace: "retain-on-failure",
    reducedMotion: "reduce",
  },
});
