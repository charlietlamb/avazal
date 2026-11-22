import { BrowserWindow, type WebContents, WebContentsView } from "electron";
import { CONTROLS_HEADER_HEIGHT, controlsPage } from "./controls-page";
import {
  type ControlsState,
  DEMO_STATE_CHANNEL,
  type PanelStatus,
} from "./demo-state";
import {
  DEMO_BACKGROUND,
  demoWebPreferences,
  htmlUrl,
  iconDataUrl,
} from "./demo-window";

const SIZE = { width: 380, height: 640, minWidth: 320, minHeight: 360 };
const PANEL_PATH = "/dev/demo?embedded=true";
const PANEL_PARTITION = "persist:avazal-demo-controls";
const NOT_FOUND_TEXT = "This page doesn't exist";
const PANEL_SETTLE_MS = 1500;
const PANEL_POLL_MS = 250;
const PANEL_TIMEOUT_MS = 10_000;

const PANEL_PROBE = `(() => {
  const text = document.body?.innerText.trim() ?? "";
  if (text.includes(${JSON.stringify(NOT_FOUND_TEXT)})) return "missing";
  return text.length > 0 ? "ready" : "checking";
})()`;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const probePanel = async (view: WebContentsView): Promise<PanelStatus> => {
  await wait(PANEL_SETTLE_MS);
  const end = Date.now() + PANEL_TIMEOUT_MS;
  while (Date.now() < end && !view.webContents.isDestroyed()) {
    const status: PanelStatus = await view.webContents
      .executeJavaScript(PANEL_PROBE)
      .catch(() => "missing");
    if (status !== "checking") {
      return status;
    }
    await wait(PANEL_POLL_MS);
  }
  return "missing";
};

export const makeControlsWindow = ({
  webUrl,
  hidden,
}: {
  readonly webUrl: string;
  readonly hidden: boolean;
}) => {
  let window: BrowserWindow | null = null;
  let state: Omit<ControlsState, "panel"> = { status: "starting", busy: true };
  let panel: PanelStatus = "checking";

  const push = () =>
    window?.webContents.send(DEMO_STATE_CHANNEL, {
      ...state,
      panel,
    } satisfies ControlsState);

  const setPanel = (next: PanelStatus) => {
    panel = next;
    push();
  };

  const attachPanel = (host: BrowserWindow) => {
    const view = new WebContentsView({
      webPreferences: {
        partition: PANEL_PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    view.setBackgroundColor(DEMO_BACKGROUND);
    const layout = () => {
      const [width = 0, height = 0] = host.getContentSize();
      view.setBounds({
        x: 0,
        y: CONTROLS_HEADER_HEIGHT,
        width,
        height: Math.max(0, height - CONTROLS_HEADER_HEIGHT),
      });
    };
    host.on("resize", layout);
    host.on("closed", () => view.webContents.close());
    setPanel("checking");
    view.webContents
      .loadURL(new URL(PANEL_PATH, webUrl).toString())
      .then(() => probePanel(view))
      .catch((): PanelStatus => "missing")
      .then((status) => {
        if (host.isDestroyed()) {
          return;
        }
        if (status === "ready") {
          layout();
          host.contentView.addChildView(view);
        } else {
          view.webContents.close();
        }
        setPanel(status);
      });
  };

  const open = () => {
    const opened = new BrowserWindow({
      ...SIZE,
      title: "Demo controls",
      fullscreenable: false,
      alwaysOnTop: true,
      titleBarStyle: "hiddenInset",
      trafficLightPosition: { x: 16, y: 14 },
      show: false,
      backgroundColor: DEMO_BACKGROUND,
      webPreferences: demoWebPreferences(),
    });
    opened.setContentProtection(true);
    opened.webContents.on("did-finish-load", push);
    opened.once("ready-to-show", () => {
      if (!hidden) {
        opened.show();
      }
    });
    opened.on("closed", () => {
      window = null;
    });
    opened.loadURL(htmlUrl(controlsPage(iconDataUrl())));
    attachPanel(opened);
    window = opened;
  };

  const show = () => {
    if (window === null) {
      open();
    } else if (!hidden) {
      window.show();
      window.focus();
    }
  };

  const update = (next: Omit<ControlsState, "panel">) => {
    state = next;
    push();
  };

  const owns = (sender: WebContents) => window?.webContents === sender;

  return { show, update, owns };
};
