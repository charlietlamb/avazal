import type { UpdateState } from "@avazal/schema/desktop/desktop";
import { config } from "../config";
import { IDLE_UPDATE, nextUpdate, type UpdateEvent } from "./update-moves";

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

let current: UpdateState = IDLE_UPDATE;
let publish: (state: UpdateState) => void = () => undefined;

const apply = (event: UpdateEvent) => {
  const next = nextUpdate(current, event);
  if (next === current) {
    return;
  }
  current = next;
  publish(next);
};

export const currentUpdate = () => current;

export const startUpdates = async (onChange: (state: UpdateState) => void) => {
  publish = onChange;
  if (config.fromSource) {
    return;
  }
  const { autoUpdater } = await import("electron-updater");
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.on("update-available", (info) =>
    apply({ _tag: "Available", version: info.version })
  );
  autoUpdater.on("download-progress", (progress) =>
    apply({ _tag: "Progress", percent: progress.percent })
  );
  autoUpdater.on("update-downloaded", (info) =>
    apply({ _tag: "Downloaded", version: info.version })
  );
  autoUpdater.on("error", (error) => {
    console.error(`update failed: ${error.message}`);
    apply({ _tag: "Failed" });
  });
  const check = () =>
    autoUpdater.checkForUpdates().catch((error: unknown) => {
      console.error(`update check failed: ${String(error)}`);
      return null;
    });
  await check();
  setInterval(check, CHECK_EVERY_MS);
};

export const installUpdate = async () => {
  if (current.status !== "ready") {
    return;
  }
  const { autoUpdater } = await import("electron-updater");
  autoUpdater.quitAndInstall();
};
