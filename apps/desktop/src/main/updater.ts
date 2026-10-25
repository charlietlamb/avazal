import { app } from "electron";

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

export const startUpdates = async () => {
  if (!app.isPackaged) {
    return;
  }
  const { autoUpdater } = await import("electron-updater");
  autoUpdater.autoDownload = true;
  autoUpdater.allowDowngrade = false;
  const check = () => autoUpdater.checkForUpdatesAndNotify().catch(() => null);
  await check();
  setInterval(check, CHECK_EVERY_MS);
};
