import { defineConfig, devices } from "@playwright/test";

export const DESIGN_BASE_URL =
  process.env.DESIGN_BASE_URL ?? "http://127.0.0.1:3007";

export default defineConfig({
  testDir: "./design-specs",
  outputDir: "../test-results/design/playwright",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    channel: process.env.DESIGN_CHANNEL ?? "chrome",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
    baseURL: DESIGN_BASE_URL,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    reducedMotion: "reduce",
    contextOptions: { reducedMotion: "reduce" },
    launchOptions: {
      executablePath: process.env.DESIGN_CHROME_PATH,
      args: ["--disable-gpu", "--disable-webgl", "--disable-3d-apis"],
    },
  },
});
