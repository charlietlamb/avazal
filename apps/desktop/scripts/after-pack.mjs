import { copyFile } from "node:fs/promises";
import { join } from "node:path";

const LEGACY_ICON = new URL("../icons/icon-legacy.icns", import.meta.url);

export default async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") {
    return;
  }
  const app = `${context.packager.appInfo.productFilename}.app`;
  await copyFile(
    LEGACY_ICON,
    join(context.appOutDir, app, "Contents", "Resources", "icon.icns")
  );
}
