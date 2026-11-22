import { BrowserWindow, type WebContents } from "electron";
import {
  DEMO_STATE_CHANNEL,
  type DemoAction,
  type LoadingState,
} from "./demo-state";
import {
  DEMO_BACKGROUND,
  demoWebPreferences,
  htmlUrl,
  iconDataUrl,
} from "./demo-window";
import { loadingPage } from "./loading-page";

const SIZE = { width: 400, height: 380 };

export const makeLoadingWindow = (hidden: boolean) => {
  let window: BrowserWindow | null = null;
  let state: LoadingState | null = null;
  let choose: ((action: DemoAction) => void) | null = null;

  const answer = (action: DemoAction) => {
    choose?.(action);
    choose = null;
  };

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
      backgroundColor: DEMO_BACKGROUND,
      webPreferences: demoWebPreferences(),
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
    opened.loadURL(htmlUrl(loadingPage(iconDataUrl())));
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

  const owns = (sender: WebContents) => window?.webContents === sender;

  return { show, ask, close, answer, owns };
};
