import { join, resolve } from "node:path";
import {
  DESKTOP_ORIGIN,
  DESKTOP_SCHEME,
  desktopChannel,
} from "@avazal/schema/desktop-bridge";
import { CHAT_CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import { Effect } from "effect";
import {
  app,
  type BrowserWindow,
  Notification,
  net,
  safeStorage,
  session,
} from "electron";
import { type DesktopAuth, makeDesktopAuth, parseDeepLink } from "./auth";
import { config } from "./config";
import { openCookieJar } from "./cookie-jar";
import { handleInvokes } from "./ipc";
import { mark } from "./marks";
import { setAppMenu } from "./menu";
import { registerAppScheme, serveApp } from "./protocol";
import { cancelRead } from "./read-cancellation";
import { harden } from "./security";
import { makeSlackApi } from "./slack/api";
import { SlackImport } from "./slack/import";
import { makeSlackRuntime } from "./slack/runtime";
import { makeSlackSync } from "./slack/sync";
import { createSlackView } from "./slack/view";
import { readFollowedThreads } from "./slack/web-api";
import { openSlack } from "./slack-link";
import { currentUpdate, installUpdate, startUpdates } from "./updater";
import { createMainWindow } from "./window";

const RENDERER_POLL_MS = 250;
const DEV_APP_NAME = "Avazal Dev";

if (config.fromSource) {
  app.setName(DEV_APP_NAME);
  app.setPath("userData", join(app.getPath("appData"), DEV_APP_NAME));
}

if (config.userData) {
  app.setPath("userData", resolve(config.userData));
}

registerAppScheme();

let window: BrowserWindow | null = null;
let auth: Promise<DesktopAuth> | null = null;
const queuedLinks: string[] = [];

const send = (channel: string, payload: unknown) =>
  window?.webContents.send(desktopChannel(channel), payload);

const focusWindow = () => {
  if (window?.isMinimized()) {
    window.restore();
  }
  if (!config.background) {
    window?.focus();
  }
};

const navigate = (path: string) => {
  window?.loadURL(`${DESKTOP_ORIGIN}${path}`);
  focusWindow();
};

const openDeepLink = async (url: string) => {
  if (!auth) {
    queuedLinks.push(url);
    return;
  }
  const link = parseDeepLink(url);
  if (link.kind === "callback") {
    await auth
      .then((ready) => ready.completeSignIn(link.token))
      .then(() => navigate("/"))
      .catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : String(error);
        send("signInFailed", reason);
        if (!config.hidden) {
          new Notification({ title: "Sign-in failed", body: reason }).show();
        }
      });
  } else if (link.kind === "open") {
    navigate(link.path);
  }
};

const openWindow = () => {
  window = createMainWindow();
  window.on("closed", () => {
    window = null;
  });
};

const waitForRenderer = async (url: string) => {
  while (
    !(await net.fetch(url).then(
      (response) => response.ok,
      () => false
    ))
  ) {
    await new Promise((done) => setTimeout(done, RENDERER_POLL_MS));
  }
};

const openJar = () =>
  openCookieJar(join(app.getPath("userData"), "session.bin"), {
    available: () => safeStorage.isAsyncEncryptionAvailable(),
    decrypt: (data) =>
      safeStorage.decryptStringAsync(data).then(({ result }) => result),
    encrypt: (text) => safeStorage.encryptStringAsync(text),
  });

const SLACK_SYNC_INTERVAL_MS = 15 * 60 * 1000;
const SLACK_SYNC_START_MS = 8000;
const SLACK_IMPORT_INTERVAL_MS = 5 * 60 * 1000;

const start = async () => {
  mark("ready");
  setAppMenu([], (id) => send("command", id), config.fromSource);
  const slackView = createSlackView();
  harden(
    session.defaultSession,
    (contents) => contents.session === slackView.session
  );
  const jar = openJar();
  const slackApi = jar.then((ready) =>
    makeSlackApi({ apiUrl: config.apiUrl, jar: ready })
  );
  const slackRuntime = slackApi.then((api) => makeSlackRuntime(slackView, api));
  app.on("will-quit", () => {
    slackRuntime.then((runtime) => runtime.dispose());
  });
  const slackSync = Promise.all([slackApi, slackRuntime]).then(
    ([api, runtime]) =>
      makeSlackSync({
        api,
        read: (teamId) => runtime.runPromise(readFollowedThreads(teamId)),
        minIntervalMs: SLACK_SYNC_INTERVAL_MS,
      })
  );
  const runSlackSync = (force: boolean) =>
    slackSync.then((sync) => sync.sync(force)).catch(() => undefined);
  const runSlackImport = () =>
    slackRuntime
      .then((runtime) =>
        runtime.runPromise(Effect.flatMap(SlackImport, (slack) => slack.run))
      )
      .catch(() => undefined);
  const syncSlack = (force: boolean) => {
    runSlackSync(force);
    runSlackImport();
  };
  serveApp({
    apiUrl: config.apiUrl,
    devUrl: config.rendererDevUrl,
    jar,
    root: config.rendererDir,
  });
  const desktopAuth = jar.then((ready) =>
    makeDesktopAuth({
      apiUrl: config.apiUrl,
      webUrl: config.webUrl,
      jar: ready,
    })
  );
  auth = desktopAuth;
  handleInvokes({
    openSlack,
    connectSlackSession: async () => {
      const ready = await desktopAuth;
      const callbackPath = "/chat";
      const errorPath = CHAT_CONNECT_RESULT_PATH;
      const linkUrl = await ready.linkUrl({
        providerId: "slack",
        callbackPath,
        errorPath,
      });
      await slackView.connect({
        linkUrl,
        appOrigins: [config.webUrl, DESKTOP_ORIGIN],
        callbackPath,
        errorPath,
        onResult: (result) => {
          if (result === "connected") {
            syncSlack(true);
          }
        },
      });
    },
    syncSlackThreads: () => runSlackSync(true).then(() => undefined),
    cancelRead,
    signIn: async (flow) => (await desktopAuth).requestSignIn(flow),
    link: async (link) => (await desktopAuth).requestLink(link),
    setMenu: (commands) =>
      setAppMenu(commands, (id) => send("command", id), config.fromSource),
    setBadge: (count) => app.dock?.setBadge(count > 0 ? String(count) : ""),
    requestUpdate: () => send("update", currentUpdate()),
    installUpdate: () => installUpdate(),
    notify: ({ title, body, path }) => {
      if (config.hidden) {
        return;
      }
      const notification = new Notification({ title, body });
      notification.on("click", () => navigate(path));
      notification.show();
    },
  });
  if (config.rendererDevUrl) {
    await waitForRenderer(config.rendererDevUrl);
  }
  openWindow();
  mark("window");
  for (const url of queuedLinks.splice(0)) {
    await openDeepLink(url);
  }
  window?.webContents.once("did-finish-load", () => {
    startUpdates((state) => send("update", state)).catch(() => undefined);
    setTimeout(() => syncSlack(false), SLACK_SYNC_START_MS);
    setInterval(() => runSlackSync(false), SLACK_SYNC_INTERVAL_MS);
    setInterval(runSlackImport, SLACK_IMPORT_INTERVAL_MS);
  });
};

if (config.hidden) {
  app.setActivationPolicy("accessory");
}

if (app.requestSingleInstanceLock()) {
  if (!config.hidden) {
    if (process.defaultApp && process.argv[1]) {
      app.setAsDefaultProtocolClient(DESKTOP_SCHEME, process.execPath, [
        resolve(process.argv[1]),
      ]);
    } else {
      app.setAsDefaultProtocolClient(DESKTOP_SCHEME);
    }
  }
  app.on("open-url", (event, url) => {
    event.preventDefault();
    openDeepLink(url);
  });
  app.on("second-instance", (_event, argv) => {
    focusWindow();
    const url = argv.find((arg) => arg.startsWith(`${DESKTOP_SCHEME}:`));
    if (url) {
      openDeepLink(url);
    }
  });
  app.on("activate", () => {
    if (window === null && auth !== null) {
      openWindow();
    }
  });
  app.on("window-all-closed", () => undefined);
  app.whenReady().then(start);
} else {
  app.quit();
}
