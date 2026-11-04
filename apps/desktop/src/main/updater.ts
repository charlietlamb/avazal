import type { UpdateState } from "@avazal/schema/desktop";
import { config } from "./config";

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;
const IDLE: UpdateState = { status: "idle" };

let current: UpdateState = IDLE;
let publish: (state: UpdateState) => void = () => undefined;

const set = (next: UpdateState) => {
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
    set({ status: "downloading", version: info.version, percent: 0 })
  );
  autoUpdater.on("download-progress", (progress) => {
    if (current.status === "downloading") {
      set({ ...current, percent: Math.round(progress.percent) });
    }
  });
  autoUpdater.on("update-downloaded", (info) =>
    set({ status: "ready", version: info.version })
  );
  autoUpdater.on("error", (error) => {
    console.error(`update failed: ${error.message}`);
    if (current.status === "downloading") {
      set(IDLE);
    }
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
