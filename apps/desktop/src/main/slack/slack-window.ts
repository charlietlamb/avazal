import { BrowserWindow } from "electron";
import { SLACK_PARTITION } from "./session/slack-session";

const LOAD_TIMEOUT_MS = 15_000;

export const delay = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const slackWindow = (sheetOf: BrowserWindow | null) =>
  new BrowserWindow({
    show: false,
    width: 520,
    height: 760,
    title: "Sign in to Slack",
    backgroundColor: "#ffffff",
    ...(sheetOf === null ? {} : { parent: sheetOf, modal: true }),
    webPreferences: {
      partition: SLACK_PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      backgroundThrottling: true,
    },
  });

export const destroyWindow = (window: BrowserWindow) => {
  if (!window.isDestroyed()) {
    window.destroy();
  }
};

export const loadWithin = (window: BrowserWindow, url: string) =>
  Promise.race([
    window.webContents.loadURL(url).catch(() => undefined),
    delay(LOAD_TIMEOUT_MS),
  ]);

export const guardNavigation = (
  window: BrowserWindow,
  allows: (url: string) => boolean
) => {
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  const block = (event: Electron.Event, url: string) => {
    if (!allows(url)) {
      event.preventDefault();
    }
  };
  contents.on("will-navigate", block);
  contents.on("will-redirect", block);
  contents.on("will-attach-webview", (event) => event.preventDefault());
};
