import { defineConfig } from "@playwright/test";

export const TODO_SHEET_BASE_URL =
  process.env.DESIGN_BASE_URL ?? "http://127.0.0.1:3007";

export default defineConfig({
  testDir: "./design-specs",
  testMatch: [
    "todo-sheet-parity.spec.ts",
    "todo-progress.spec.ts",
    "todo-context-fuzz.spec.ts",
    "todo-pane-hover-fuzz.spec.ts",
    "todo-group-handoff.spec.ts",
  ],
  outputDir: "../test-results/todo-sheet/playwright",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: "list",
  use: {
    baseURL: TODO_SHEET_BASE_URL,
    viewport: { width: 1176, height: 620 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    launchOptions: {
      args: ["--disable-gpu", "--font-render-hinting=none"],
    },
  },
});
