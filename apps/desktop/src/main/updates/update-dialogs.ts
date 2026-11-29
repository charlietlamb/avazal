import { app, dialog, type MessageBoxOptions } from "electron";

export type CheckOutcome =
  | { readonly _tag: "Current" }
  | { readonly _tag: "Downloading"; readonly version: string }
  | { readonly _tag: "Ready"; readonly version: string }
  | { readonly _tag: "Reinstall"; readonly version: string }
  | { readonly _tag: "Failed" };

const CONFIRM = 0;

const outcomeDialog = (outcome: CheckOutcome): MessageBoxOptions => {
  switch (outcome._tag) {
    case "Current":
      return {
        type: "info",
        message: `${app.name} is up to date`,
        detail: `Version ${app.getVersion()} is the latest version.`,
      };
    case "Downloading":
      return {
        type: "info",
        message: `Downloading ${app.name} ${outcome.version}`,
        detail:
          "Update appears in the title bar when it is ready. It also installs the next time you quit.",
      };
    case "Ready":
      return {
        type: "info",
        message: `${app.name} ${outcome.version} is ready to install`,
        detail: "Restart now to finish updating, or it installs when you quit.",
        buttons: ["Restart Now", "Later"],
        defaultId: CONFIRM,
        cancelId: 1,
      };
    case "Reinstall":
      return {
        type: "warning",
        message: `${app.name} ${outcome.version} can't install itself`,
        detail:
          "Download it, then drag it into Applications and replace this version.",
        buttons: ["Download", "Later"],
        defaultId: CONFIRM,
        cancelId: 1,
      };
    default:
      return {
        type: "warning",
        message: "Could not check for updates",
        detail: "Check your connection and try again.",
      };
  }
};

export const showCheckOutcome = async (outcome: CheckOutcome) =>
  (await dialog.showMessageBox(outcomeDialog(outcome))).response === CONFIRM &&
  (outcome._tag === "Ready" || outcome._tag === "Reinstall");
