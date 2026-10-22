import { rmSync } from "node:fs";
import { writeReport } from "./report";
import { PER_ARTBOARD_DIR } from "./results";

const WEB_DIR = new URL("../../", import.meta.url).pathname;

rmSync(PER_ARTBOARD_DIR, { recursive: true, force: true });
const playwright = Bun.spawn(
  [
    "bunx",
    "playwright",
    "test",
    "-c",
    "e2e/design.config.ts",
    ...process.argv.slice(2).filter((arg) => arg !== "--"),
  ],
  { cwd: WEB_DIR, stdout: "inherit", stderr: "inherit", env: process.env }
);
const exitCode = await playwright.exited;
console.log(`Report: ${writeReport()}`);
process.exit(exitCode);
