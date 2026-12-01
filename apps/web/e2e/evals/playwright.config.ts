import { defineConfig } from "@playwright/test";
import base from "../playwright.config";

export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: "*.eval.ts",
  globalSetup: "../global-setup.ts",
  retries: 0,
});
