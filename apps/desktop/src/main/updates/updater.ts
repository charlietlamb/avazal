import type { UpdateState } from "@avazal/schema/desktop/desktop";
import { powerMonitor, shell, autoUpdater as squirrel } from "electron";
import type { AppUpdater } from "electron-updater";
import { config } from "../config";
import { canSelfUpdate, offerMoveToApplications } from "./install-location";
import { type CheckOutcome, showCheckOutcome } from "./update-dialogs";
import { IDLE_UPDATE, nextUpdate, type UpdateEvent } from "./update-moves";

const CHECK_EVERY_MS = 60 * 60 * 1000;
const RETRY_AFTER_MS = 10 * 60 * 1000;
const WAKE_CHECK_AFTER_MS = 10 * 60 * 1000;

let current: UpdateState = IDLE_UPDATE;
let publish: (state: UpdateState) => void = () => undefined;
let updater: Promise<AppUpdater> | null = null;
let lastCheck = 0;
let retry: ReturnType<typeof setTimeout> | undefined;

const apply = (event: UpdateEvent) => {
  const next = nextUpdate(current, event);
  if (next === current) {
    return;
  }
  current = next;
  publish(next);
};

const loadUpdater = async () => {
  squirrel.on("error", (error) => {
    console.error(`update rejected: ${error.message}`);
    apply({ _tag: "Rejected", downloadUrl: `${config.webUrl}/download` });
  });
  const { autoUpdater } = await import("electron-updater");
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  let downloaded: string | null = null;
  autoUpdater.on("update-available", (info) =>
    apply({ _tag: "Available", version: info.version })
  );
  autoUpdater.on("download-progress", (progress) =>
    apply({ _tag: "Progress", percent: progress.percent })
  );
  autoUpdater.on("update-downloaded", (info) => {
    downloaded = info.version;
  });
  squirrel.on("update-downloaded", () => {
    if (downloaded !== null) {
      apply({ _tag: "Downloaded", version: downloaded });
    }
  });
  autoUpdater.on("error", (error) => {
    console.error(`update failed: ${error.message}`);
    apply({ _tag: "Failed" });
    clearTimeout(retry);
    if (current.status !== "reinstall") {
      retry = setTimeout(checkQuietly, RETRY_AFTER_MS);
    }
  });
  return autoUpdater;
};

const check = async () => {
  clearTimeout(retry);
  lastCheck = Date.now();
  updater ??= loadUpdater();
  return (await updater).checkForUpdates();
};

const checkQuietly = () =>
  check().catch((error: unknown) => {
    console.error(`update check failed: ${String(error)}`);
    return null;
  });

const checkAfterWake = () => {
  if (Date.now() - lastCheck >= WAKE_CHECK_AFTER_MS) {
    checkQuietly();
  }
};

export const currentUpdate = () => current;

export const startUpdates = async (onChange: (state: UpdateState) => void) => {
  publish = onChange;
  if (config.fromSource) {
    return;
  }
  if (!canSelfUpdate()) {
    if (!config.hidden) {
      await offerMoveToApplications();
    }
    return;
  }
  powerMonitor.on("resume", checkAfterWake);
  powerMonitor.on("unlock-screen", checkAfterWake);
  setInterval(checkQuietly, CHECK_EVERY_MS);
  await checkQuietly();
};

export const installUpdate = async () => {
  if (current.status === "reinstall") {
    await shell.openExternal(current.downloadUrl);
    return;
  }
  if (current.status !== "ready") {
    return;
  }
  const { autoUpdater } = await import("electron-updater");
  autoUpdater.quitAndInstall();
};

const settledOutcome = (): CheckOutcome | null => {
  const state = currentUpdate();
  switch (state.status) {
    case "ready":
      return { _tag: "Ready", version: state.version };
    case "reinstall":
      return { _tag: "Reinstall", version: state.version };
    default:
      return null;
  }
};

const checkOutcome = async (): Promise<CheckOutcome> => {
  const settled = settledOutcome();
  if (settled !== null) {
    return settled;
  }
  const result = await check().catch(() => undefined);
  if (result === undefined) {
    return { _tag: "Failed" };
  }
  return (
    settledOutcome() ??
    (result?.isUpdateAvailable
      ? { _tag: "Downloading", version: result.updateInfo.version }
      : { _tag: "Current" })
  );
};

export const checkForUpdatesNow = async () => {
  if (!canSelfUpdate()) {
    await offerMoveToApplications();
    return;
  }
  if (await showCheckOutcome(await checkOutcome())) {
    await installUpdate();
  }
};
