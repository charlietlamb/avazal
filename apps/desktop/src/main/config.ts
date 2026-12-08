import { delimiter, join } from "node:path";
import {
  DESKTOP_SCHEME,
  DEV_DESKTOP_SCHEME,
} from "@avazal/schema/desktop/bridge";
import { Data, Duration } from "effect";

class DesktopBuildSettingMissing extends Data.TaggedError(
  "DesktopBuildSettingMissing"
)<{ readonly setting: string; readonly message: string }> {}

const DEVICE_STATUS_MS = 30_000;

const env = (name: string) => process.env[name] || undefined;

const fromSource = process.defaultApp === true;

const demoRoot = fromSource ? env("AVAZAL_DEMO_ROOT") : undefined;

const BUILT_IN: Record<string, string | undefined> = {
  AVAZAL_API_URL: import.meta.env.MAIN_VITE_AVAZAL_API_URL,
  AVAZAL_WEB_URL: import.meta.env.MAIN_VITE_AVAZAL_WEB_URL,
  AVAZAL_DESKTOP_SCHEME: import.meta.env.MAIN_VITE_AVAZAL_DESKTOP_SCHEME,
};

const scheme =
  env("AVAZAL_DESKTOP_SCHEME") ??
  BUILT_IN.AVAZAL_DESKTOP_SCHEME ??
  (fromSource ? DEV_DESKTOP_SCHEME : DESKTOP_SCHEME);

const required = (name: string, devFallback: string) => {
  const value = env(name) ?? BUILT_IN[name];
  if (value) {
    return value;
  }
  if (!fromSource) {
    throw new DesktopBuildSettingMissing({
      setting: name,
      message: `${name} is not configured for this build`,
    });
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
    env("BETTER_AUTH_URL") ?? "http://localhost:3005"
  ),
  scheme,
  rendererDevUrl: env("ELECTRON_RENDERER_URL") ?? env("AVAZAL_RENDERER_URL"),
  rendererDir: fromSource
    ? join(import.meta.dirname, "../../../web/.output-desktop/public")
    : join(process.resourcesPath, "renderer"),
  cli: fromSource
    ? {
        command: "bun",
        args: [join(import.meta.dirname, "../../../cli/src/main.ts")],
      }
    : { command: join(process.resourcesPath, "bin", "avazal"), args: [] },
  appName: env("AVAZAL_APP_NAME"),
  userData: env("AVAZAL_USER_DATA"),
  demo:
    demoRoot === undefined
      ? undefined
      : {
          root: demoRoot,
          script:
            env("AVAZAL_DEMO_SCRIPT") ?? join(demoRoot, "scripts/demo/demo.sh"),
          stateDir: env("DEMO_STATE_DIR") ?? join(demoRoot, ".e2e/demo"),
        },
  checkoutRoots: env("AVAZAL_CHECKOUT_ROOTS")?.split(delimiter),
  deviceStatusEvery: Duration.millis(
    Number(env("AVAZAL_DEVICE_STATUS_MS") ?? DEVICE_STATUS_MS)
  ),
  background: env("AVAZAL_BACKGROUND") === "1",
  hidden: env("AVAZAL_HIDDEN") === "1",
  mockKeychain: import.meta.env.MAIN_VITE_AVAZAL_MOCK_KEYCHAIN === "1",
  fromSource,
  devActions: fromSource || scheme === DEV_DESKTOP_SCHEME,
};
