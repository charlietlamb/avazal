import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { DESKTOP_ORIGIN } from "@avazal/schema/desktop/bridge";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { Either } from "effect";
import { app, BrowserWindow, dialog } from "electron";
import { config } from "../config";
import { mark } from "../marks";
import { attachContextMenu } from "./context-menu";
import { readWindowState, type WindowState } from "./window-state";
import { windowBackground } from "./window-theme";

const DEFAULT_SIZE = { width: 1280, height: 820 };
const MIN_SIZE = { minWidth: 960, minHeight: 600 };
const PINCH_LIMITS = { minimum: 1, maximum: 3 };

const stateFile = () => join(app.getPath("userData"), "window.json");

const saveState = (window: BrowserWindow) => {
  const saved = Either.try({
    try: () =>
      writeFileSync(
        stateFile(),
        JSON.stringify({
          bounds: window.getNormalBounds(),
          maximized: window.isMaximized(),
          zoomLevel: window.webContents.getZoomLevel(),
        } satisfies WindowState)
      ),
    catch: String,
  });
  if (Either.isLeft(saved)) {
    console.error(`window state not saved: ${saved.left}`);
  }
};

export const createMainWindow = (path: string = WORKSPACE_PATHS.home) => {
  const state = readWindowState(stateFile());
  const window = new BrowserWindow({
    ...DEFAULT_SIZE,
    ...state.bounds,
    ...MIN_SIZE,
    title: "Avazal",
    show: !(config.background || config.hidden),
    focusable: !config.hidden,
    paintWhenInitiallyHidden: true,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 15 },
    backgroundColor: windowBackground(),
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      backgroundThrottling: !config.hidden,
      spellcheck: true,
      v8CacheOptions: "bypassHeatCheck",
    },
  });
  if (state.maximized) {
    window.maximize();
  }
  if (config.background && !config.hidden) {
    window.showInactive();
  }
  mark("shown");
  window.webContents.once("did-finish-load", () => {
    window.webContents.setZoomLevel(state.zoomLevel ?? 0);
  });
  window.webContents
    .setVisualZoomLevelLimits(PINCH_LIMITS.minimum, PINCH_LIMITS.maximum)
    .catch(() => undefined);
  window.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(window, {
      type: "question",
      buttons: ["Leave", "Stay"],
      defaultId: 1,
      cancelId: 1,
      message: "Leave with an unsent draft?",
      detail: "Your draft is saved, but it has not been sent.",
    });
    if (choice === 0) {
      event.preventDefault();
    }
  });
  attachContextMenu(window);
  window.on("close", () => saveState(window));
  window.loadURL(`${DESKTOP_ORIGIN}${path}`);
  return window;
};
