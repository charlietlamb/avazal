import { defineConfig, devices } from "@playwright/test";

const port = 3106;

export default defineConfig({
  testDir: "./specs",
  outputDir: "./.output",
  fullyParallel: true,
  timeout: 60_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    timezoneId: "UTC",
    locale: "en-GB",
    reducedMotion: "reduce",
    launchOptions: {
      args: ["--font-render-hinting=none", "--disable-lcd-text"],
    },
  },
  webServer: {
    command: `bunx vite --port ${port} --strictPort`,
    cwd: new URL("..", import.meta.url).pathname,
    port,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
