import type { UpdateState } from "@avazal/schema/desktop/desktop";
import { app, powerMonitor, shell, autoUpdater as squirrel } from "electron";
import type { AppUpdater } from "electron-updater";
import { config } from "../config";
import {
  canSelfUpdate,
  mustMove,
  offerMoveToApplications,
} from "./install-location";
import { type CheckOutcome, showCheckOutcome } from "./update-dialogs";
import { IDLE_UPDATE, nextUpdate, type UpdateEvent } from "./update-moves";

const CHECK_EVERY_MS = 5 * 60 * 1000;
const RETRY_AFTER_MS = 2 * 60 * 1000;
const STALE_AFTER_MS = 60 * 1000;

let current: UpdateState = IDLE_UPDATE;
let publish: (state: UpdateState) => void = () => undefined;
let beforeInstall: () => void = () => undefined;
let updater: Promise<AppUpdater> | null = null;
let lastCheck = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let offerWhenSettled = false;

const downloadUrl = () => `${config.webUrl}/download`;

const apply = (event: UpdateEvent) => {
  const next = nextUpdate(current, event);
  if (next === current) {
    return;
  }
  current = next;
  publish(next);
  if (offerWhenSettled && next.status !== "downloading") {
    offerWhenSettled = false;
    const settled = settledOutcome();
    if (settled !== null) {
      offer(settled);
    }
  }
};

const loadUpdater = async () => {
  squirrel.on("error", (error) => {
    console.error(`update rejected: ${error.message}`);
    apply({ _tag: "Rejected", downloadUrl: downloadUrl() });
  });
  const { autoUpdater } = await import("electron-updater");
  autoUpdater.autoDownload = canSelfUpdate();
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  let downloaded: string | null = null;
  autoUpdater.on("update-available", (info) => {
    apply({ _tag: "Available", version: info.version });
    if (!autoUpdater.autoDownload) {
      apply({ _tag: "Rejected", downloadUrl: downloadUrl() });
    }
  });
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

const settledOutcome = (): CheckOutcome | null => {
  switch (current.status) {
    case "ready":
      return { _tag: "Ready", version: current.version };
    case "reinstall":
      return { _tag: "Reinstall", version: current.version };
    default:
      return null;
  }
};

const check = async () => {
  clearTimeout(retry);
  lastCheck = Date.now();
  updater ??= loadUpdater();
  const result = await (await updater).checkForUpdates();
  result?.downloadPromise?.catch(() => undefined);
  return result;
};

const checkQuietly = () =>
  settledOutcome() === null
    ? check().catch((error: unknown) => {
        console.error(`update check failed: ${String(error)}`);
        return null;
      })
    : Promise.resolve(null);

const checkIfStale = () => {
  if (Date.now() - lastCheck >= STALE_AFTER_MS) {
    checkQuietly();
  }
};

export const currentUpdate = () => current;

export const startUpdates = async (
  onChange: (state: UpdateState) => void,
  onInstall: () => void
) => {
  publish = onChange;
  beforeInstall = onInstall;
  if (config.fromSource) {
    return;
  }
  if (mustMove()) {
    if (!config.hidden) {
      await offerMoveToApplications();
    }
    return;
  }
  powerMonitor.on("resume", checkIfStale);
  powerMonitor.on("unlock-screen", checkIfStale);
  app.on("browser-window-focus", checkIfStale);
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
  beforeInstall();
  autoUpdater.quitAndInstall();
};

const offer = async (outcome: CheckOutcome) => {
  if (await showCheckOutcome(outcome)) {
    await installUpdate();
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
  if (mustMove()) {
    await offerMoveToApplications();
    return;
  }
  const outcome = await checkOutcome();
  offerWhenSettled = outcome._tag === "Downloading";
  await offer(outcome);
};
