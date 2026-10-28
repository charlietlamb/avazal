import { copyFile } from "node:fs/promises";
import { join } from "node:path";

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
}
