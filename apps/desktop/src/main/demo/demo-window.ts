import { readFileSync } from "node:fs";
import { join } from "node:path";

export const DEMO_ICON = join(import.meta.dirname, "../../icons/icon-demo.png");

export const DEMO_BACKGROUND = "#141415";

export const iconDataUrl = () =>
  `data:image/png;base64,${readFileSync(DEMO_ICON).toString("base64")}`;

export const htmlUrl = (html: string) =>
  `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

export const demoWebPreferences = () => ({
  preload: join(import.meta.dirname, "../preload/demo.js"),
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
});
