import { accessSync, constants } from "node:fs";
import { dirname, resolve } from "node:path";
import { app, dialog } from "electron";

const MOVE = 0;

const bundlePath = () => resolve(process.execPath, "../../..");

export const canSelfUpdate = () => {
  try {
    accessSync(dirname(bundlePath()), constants.W_OK);
    return true;
  } catch {
    return false;
  }
};

export const mustMove = () =>
  !(canSelfUpdate() || app.isInApplicationsFolder());

export const offerMoveToApplications = async () => {
  const { response } = await dialog.showMessageBox({
    type: "question",
    message: `Move ${app.name} to Applications?`,
    detail: `${app.name} can only update itself once it is in your Applications folder.`,
    buttons: ["Move to Applications", "Not Now"],
    defaultId: MOVE,
    cancelId: 1,
  });
  if (response !== MOVE) {
    return;
  }
  try {
    app.moveToApplicationsFolder();
  } catch (error) {
    console.error(`move to Applications failed: ${String(error)}`);
  }
};
