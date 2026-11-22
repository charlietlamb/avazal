import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BrowserWindow, ipcMain } from "electron";
import {
  DEMO_ACTION_CHANNEL,
  DEMO_STATE_CHANNEL,
  type DemoAction,
  isDemoAction,
  type LoadingState,
} from "./demo-state";
import { loadingPage } from "./loading-page";

export const DEMO_ICON = join(import.meta.dirname, "../../icons/icon-demo.png");

const SIZE = { width: 400, height: 380 };

const pageUrl = () => {
  const icon = `data:image/png;base64,${readFileSync(DEMO_ICON).toString("base64")}`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(loadingPage(icon))}`;
};

export const makeLoadingWindow = (hidden: boolean) => {
  let window: BrowserWindow | null = null;
  let state: LoadingState | null = null;
  let choose: ((action: DemoAction) => void) | null = null;

  const answer = (action: DemoAction) => {
    choose?.(action);
    choose = null;
  };

  ipcMain.on(DEMO_ACTION_CHANNEL, (event, action: unknown) => {
    if (window && event.sender === window.webContents && isDemoAction(action)) {
      answer(action);
    }
  });

  const push = () => window?.webContents.send(DEMO_STATE_CHANNEL, state);

  const open = () => {
    const opened = new BrowserWindow({
      ...SIZE,
      title: "Avazal Demo",
      frame: false,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      show: false,
      backgroundColor: "#141415",
      webPreferences: {
        preload: join(import.meta.dirname, "../preload/demo.js"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    opened.webContents.on("did-finish-load", push);
    opened.once("ready-to-show", () => {
      if (!hidden) {
        opened.show();
      }
    });
    opened.on("closed", () => {
      window = null;
      answer("dismiss");
    });
    opened.loadURL(pageUrl());
    window = opened;
  };

  const show = (next: LoadingState) => {
    state = next;
    if (window === null) {
      open();
    } else {
      push();
    }
  };

  const ask = (next: LoadingState) =>
    new Promise<DemoAction>((done) => {
      choose = done;
      show(next);
    });

  const close = () => {
    choose = null;
    window?.destroy();
  };

  return { show, ask, close };
};
