import { execFile } from "node:child_process";
import { copyFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const DEV_SCHEME = "com.avazal.desktop.dev";

export default async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") {
    return;
  }
  const app = `${context.packager.appInfo.productFilename}.app`;
  await copyFile(
    new URL(
      app === "Avazal Dev.app"
        ? "../icons/icon-dev.icns"
        : "../icons/icon-legacy.icns",
      import.meta.url
    ),
    join(context.appOutDir, app, "Contents", "Resources", "icon.icns")
  );
  if (app === "Avazal Dev.app") {
    await run("/usr/libexec/PlistBuddy", [
      "-c",
      `Set :CFBundleURLTypes:0:CFBundleURLSchemes:0 ${DEV_SCHEME}`,
      join(context.appOutDir, app, "Contents", "Info.plist"),
    ]);
  }
}
