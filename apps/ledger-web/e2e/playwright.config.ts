import { defineConfig, devices } from "@playwright/test";

const port = 3106;
const viewport = { width: 1440, height: 900 };

export default defineConfig({
  testDir: "./specs",
  outputDir: "./.output",
  fullyParallel: true,
  timeout: 60_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${port}`,
    viewport,
    deviceScaleFactor: 1,
    timezoneId: "UTC",
    locale: "en-GB",
    reducedMotion: "reduce",
    launchOptions: {
      args: ["--font-render-hinting=none", "--disable-lcd-text"],
    },
  },
  projects: [
    { name: "parity", testMatch: "paper-parity.spec.ts" },
    {
      name: "flows",
      testMatch: "flows.spec.ts",
      use: {
        reducedMotion: "no-preference",
        video: process.env.RECORD ? { mode: "on", size: viewport } : "off",
        launchOptions: {
          args: ["--font-render-hinting=none", "--disable-lcd-text"],
          slowMo: process.env.RECORD ? 350 : 0,
        },
      },
    },
  ],
  webServer: {
    command: `bunx vite --port ${port} --strictPort`,
    cwd: new URL("..", import.meta.url).pathname,
    port,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
