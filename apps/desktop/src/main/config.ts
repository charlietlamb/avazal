import { join } from "node:path";
import { app } from "electron";

const env = (name: string) => process.env[name] || undefined;

const BUILT_IN: Record<string, string | undefined> = {
  AVAZAL_API_URL: import.meta.env.MAIN_VITE_AVAZAL_API_URL,
  AVAZAL_WEB_URL: import.meta.env.MAIN_VITE_AVAZAL_WEB_URL,
};

const required = (name: string, devFallback: string) => {
  const value = env(name) ?? BUILT_IN[name];
  if (value) {
    return value;
  }
  if (app.isPackaged) {
    throw new Error(`${name} is not configured for this build`);
  }
  return devFallback;
};

export const config = {
  apiUrl: required(
    "AVAZAL_API_URL",
    env("AUTH_SERVER_URL") ?? "http://127.0.0.1:3003"
  ),
  webUrl: required(
    "AVAZAL_WEB_URL",
    env("AVAZAL_RENDERER_URL") ??
      env("BETTER_AUTH_URL") ??
      "http://localhost:3005"
  ),
  rendererDevUrl: env("ELECTRON_RENDERER_URL") ?? env("AVAZAL_RENDERER_URL"),
  rendererDir: app.isPackaged
    ? join(process.resourcesPath, "renderer")
    : join(import.meta.dirname, "../../../web/.output-desktop/public"),
  userData: env("AVAZAL_USER_DATA"),
  background: env("AVAZAL_BACKGROUND") === "1",
};
