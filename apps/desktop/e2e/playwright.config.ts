import { defineConfig } from "@playwright/test";
import { tagFilter } from "../../web/e2e/tags";

export default defineConfig({
  testDir: "./specs",
  fullyParallel: false,
  workers: 1,
  ...tagFilter(process.platform === "darwin" ? [] : ["@macos"]),
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_WEB_URL ?? process.env.BETTER_AUTH_URL,
    trace: "retain-on-failure",
  },
});
