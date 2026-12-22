import { hostname } from "node:os";
import { join, resolve } from "node:path";
import { DESKTOP_ORIGIN, desktopChannel } from "@avazal/schema/desktop/bridge";
import type { DesktopEvent, MenuCommand } from "@avazal/schema/desktop/desktop";
import { LOCAL_MCP_PORT } from "@avazal/schema/desktop/local-mcp";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import {
  app,
  type BrowserWindow,
  Notification,
  net,
  powerMonitor,
  safeStorage,
  session,
  shell,
} from "electron";
import { checkoutRoots } from "./agents/detect";
import { startDevice } from "./agents/device";
import { cliPath, makeRunCli } from "./agents/run-cli";
import { type DesktopAuth, makeDesktopAuth, parseDeepLink } from "./auth/auth";
import { type CookieJar, openCookieJar } from "./auth/cookie-jar";
import { deviceCacheKey } from "./auth/device-cache-key";
import { config } from "./config";
import { type Demo, makeDemo } from "./demo/demo";
import { saveDownloads } from "./downloads";
import {
  callListeners,
  handleIpc,
  invokeListeners,
  readListeners,
} from "./ipc";
import { mark } from "./marks";
import { makeAgentConfigs } from "./mcp/agent-configs";
import { askIdentity } from "./mcp/ask-identity";
import { makeIdentityClient } from "./mcp/identity-client";
import { makeLocalMcp } from "./mcp/local-mcp";
import { makeLocalMcpControl } from "./mcp/local-mcp-control";
import { openLocalMcpStore } from "./mcp/local-mcp-store";
import { makeMediaCache } from "./media/media-cache";
import { startNotices } from "./notices";
import { registerAppScheme, serveApp } from "./protocol";
import { cancelRead } from "./read-cancellation";
import { harden } from "./security";
import { makeDesktopSlack } from "./slack/desktop-slack";
import { importApiLayer } from "./slack/import/import-api";
import { makeFullSyncSwitch } from "./slack/import/sync/full-sync-switch";
import { slackResetFor } from "./slack/session/session-reset";
import { createSlackView } from "./slack/view";
import { openSlack } from "./slack-link";
import { saveResumePath, takeResumePath } from "./updates/resume-path";
import {
  checkForUpdatesNow,
  currentUpdate,
  installUpdate,
  startUpdates,
} from "./updates/updater";
import { setAppMenu } from "./window/menu";
import { createMainWindow } from "./window/window";
import { setWindowTheme } from "./window/window-theme";

const RENDERER_POLL_MS = 250;
const DEV_APP_NAME = "Avazal Dev";
const LOCAL_HOST = /\.local$/;

if (config.fromSource) {
  const name = config.appName ?? DEV_APP_NAME;
  app.setName(name);
  app.setPath("userData", join(app.getPath("appData"), name));
}

if (config.userData) {
  app.setPath("userData", resolve(config.userData));
}

if (config.mockKeychain) {
  app.commandLine.appendSwitch("use-mock-keychain");
}

registerAppScheme();

let window: BrowserWindow | null = null;
let auth: Promise<DesktopAuth> | null = null;
let wakeFeeds: (() => void) | null = null;
let demo: Demo | null = null;
let menuCommands: readonly MenuCommand[] = [];
let checkSlackColumns: (() => void) | null = null;
const queuedLinks: string[] = [];
const resumeFile = join(app.getPath("userData"), "resume-path");
let resumedPath = takeResumePath(resumeFile);
const defaultPath = config.demo ? WORKSPACE_PATHS.home : WORKSPACE_PATHS.chat;
let startPath = resumedPath ?? defaultPath;

const send = <K extends keyof DesktopEvent>(
  channel: K,
  payload: DesktopEvent[K]
) => window?.webContents.send(desktopChannel(channel), payload);

const setMenu = (commands: readonly MenuCommand[]) => {
  menuCommands = commands;
  setAppMenu(commands, (id) => send("command", id), config.fromSource, {
    appItems: [
      ...(config.fromSource
        ? []
        : [{ label: "Check for Updates…", click: checkForUpdatesNow }]),
      ...(config.devActions
        ? [
            {
              label: "Run Slack column checks",
              click: () => checkSlackColumns?.(),
            },
          ]
        : []),
    ],
    menus: demo ? [demo.menu()] : [],
  });
};

const focusWindow = () => {
  if (window?.isMinimized()) {
    window.restore();
  }
  if (!config.background) {
    window?.focus();
  }
};

const openWindow = (path: string = defaultPath) => {
  window = createMainWindow(path);
  window.on("closed", () => {
    window = null;
    resumedPath = null;
  });
};

const navigate = (path: string) => {
  if (window === null) {
    openWindow(path);
  } else {
    window.loadURL(`${DESKTOP_ORIGIN}${path}`);
  }
  focusWindow();
};

const reloadHome = () =>
  new Promise<void>((done) => {
    navigate(WORKSPACE_PATHS.home);
    window?.webContents.once("did-finish-load", () => done());
  });

const completeSignIn = (signingIn: Promise<string>) =>
  signingIn
    .then((returnTo) => {
      wakeFeeds?.();
      navigate(returnTo);
    })
    .catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error);
      send("signInFailed", reason);
      if (!config.hidden) {
        new Notification({ title: "Sign-in failed", body: reason }).show();
      }
    });

const openDeepLink = async (url: string) => {
  const link = parseDeepLink(url, config.scheme);
  if (!auth) {
    if (link.kind === "open") {
      startPath = link.path;
    } else {
      queuedLinks.push(url);
    }
    return;
  }
  if (link.kind === "callback") {
    await completeSignIn(
      auth.then((ready) => ready.completeSignIn(link.token))
    );
  } else if (link.kind === "open") {
    navigate(link.path);
  }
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

const sealedStorage = {
  available: () => safeStorage.isAsyncEncryptionAvailable(),
  decrypt: (data: Buffer) =>
    safeStorage.decryptStringAsync(data).then(({ result }) => result),
  encrypt: (text: string) => safeStorage.encryptStringAsync(text),
};

const openJar = () =>
  openCookieJar(join(app.getPath("userData"), "session.bin"), sealedStorage);

const openLocalMcp = async (jar: CookieJar) => {
  const store = await openLocalMcpStore(
    join(app.getPath("userData"), "local-mcp.bin"),
    sealedStorage
  );
  const mcp = makeLocalMcp({
    apiUrl: config.apiUrl,
    ask: askIdentity(() => window),
    identities: makeIdentityClient(config.apiUrl, jar),
    port: LOCAL_MCP_PORT,
    store,
  });
  const control = makeLocalMcpControl(
    mcp,
    store,
    makeAgentConfigs(config.cli, app.getPath("home")),
    config.cli
  );
  await control({});
  return { control, mcp };
};

const SLACK_SYNC_START_MS = 8000;
const MEDIA_CACHE_BYTES = 1024 * 1024 * 1024;
const MEDIA_FILE_BYTES = 50 * 1024 * 1024;

const start = async () => {
  mark("ready");
  setMenu([]);
  const slackView = createSlackView({ parent: () => window });
  harden(
    session.defaultSession,
    (contents) => contents.session === slackView.session
  );
  const showDownload = saveDownloads({
    session: session.defaultSession,
    dir: () => app.getPath("downloads"),
    onSaved: (download) => send("download", download),
  });
  const jar = openJar();
  const slack = makeDesktopSlack({
    view: slackView,
    api: jar.then((ready) =>
      importApiLayer({ apiUrl: config.apiUrl, jar: ready })
    ),
    emit: (statuses) => send("slackImport", statuses),
    emitEphemeral: (event) => send("slackEphemeral", event),
    fullSync: makeFullSyncSwitch(
      join(app.getPath("userData"), "slack-full-sync-off.json")
    ),
  });
  checkSlackColumns = () => {
    slack.checkColumns(app.getPath("logs"), app.getVersion()).then(
      (file) => shell.showItemInFolder(file),
      (error: unknown) =>
        console.error(`slack column checks failed: ${String(error)}`)
    );
  };
  const notices = startNotices({
    apiUrl: config.apiUrl,
    jar,
    native: !config.hidden && Notification.isSupported(),
    shownFile: join(app.getPath("userData"), "notices-shown.json"),
    window: () => window,
    deliverInApp: (notice) => send("notice", notice),
    retractInApp: (id) => send("noticeRetracted", id),
    createNative: ({ title, body, path }) => {
      const notification = new Notification({ title, body });
      notification.on("click", () => navigate(path));
      return notification;
    },
  });
  const home = app.getPath("home");
  const device = startDevice({
    apiUrl: config.apiUrl,
    idFile: join(app.getPath("userData"), "device-id"),
    jar,
    name: hostname().replace(LOCAL_HOST, ""),
    roots: config.checkoutRoots ?? checkoutRoots(home),
    run: makeRunCli({ ...process.env, PATH: cliPath(home, process.env.PATH) }),
    statusEvery: config.deviceStatusEvery,
  });
  wakeFeeds = () => {
    notices.wake();
    device.wake();
  };
  powerMonitor.on("resume", wakeFeeds);
  powerMonitor.on("unlock-screen", wakeFeeds);
  app.on("browser-window-focus", device.redetect);
  const localMcp = jar.then(openLocalMcp);
  let cookieJar: CookieJar | null = null;
  jar.then(
    (ready) => {
      cookieJar = ready;
    },
    () => undefined
  );
  app.on("will-quit", (event) => {
    if (cookieJar?.writing()) {
      event.preventDefault();
      cookieJar.flushed().finally(() => app.quit());
      return;
    }
    slack.dispose();
    notices.stop();
    device.stop();
    localMcp.then(
      ({ mcp }) => mcp.stop(),
      () => undefined
    );
  });
  serveApp({
    apiUrl: config.apiUrl,
    devUrl: config.rendererDevUrl,
    jar,
    mediaCache: makeMediaCache({
      dir: join(app.getPath("userData"), "media-cache"),
      maxBytes: MEDIA_CACHE_BYTES,
      maxFileBytes: MEDIA_FILE_BYTES,
    }),
    root: config.rendererDir,
    onUploadProgress: (id, fraction) =>
      send("uploadProgress", { id, fraction }),
    onApiResult: (result) => {
      slack.onApiResult(result);
      if (slackResetFor(result) === "signed_out") {
        localMcp.then(
          ({ mcp }) => mcp.signedOut(),
          () => undefined
        );
      }
    },
  });
  const desktopAuth = jar.then((ready) =>
    makeDesktopAuth({
      apiUrl: config.apiUrl,
      webUrl: config.webUrl,
      jar: ready,
    })
  );
  handleIpc([
    ...readListeners({
      deviceCacheKey,
      resumedUpdate: async () => resumedPath !== null,
      webUrl: async () => config.webUrl,
    }),
    ...callListeners({
      slackRequest: slack.request,
      localMcp: async (change) => (await localMcp).control(change),
      signInSlack: async (request) => {
        const outcome = await slackView
          .signIn(request)
          .catch((error: unknown) => {
            console.error(`slack sign-in failed: ${String(error)}`);
            return "failed" as const;
          });
        if (outcome === "signed_in") {
          slack.turnOnFullSync(request.teamId);
        }
        slack.sync(true);
        return outcome;
      },
    }),
    ...invokeListeners({
      openSlack,
      prepareSlackSignIn: (domain) => slackView.prepareSignIn(domain),
      turnOffSlackFullSync: slack.turnOffFullSync,
      refreshSlackImport: () => slack.sync(true),
      importSlackHistory: slack.importHistory,
      importSlackThread: slack.importThread,
      sendSlackTyping: slack.typing,
      requestSlackImport: () => slack.requestStatus(),
      cancelRead,
      signIn: async (request) =>
        demo
          ? completeSignIn(demo.signIn().then(() => WORKSPACE_PATHS.home))
          : (await desktopAuth).requestSignIn(request),
      link: async (link) => (await desktopAuth).requestLink(link),
      setMenu,
      setBadge: (count) => app.dock?.setBadge(count > 0 ? String(count) : ""),
      setWindowTheme,
      notify: notices.deliver,
      requestUpdate: () => send("update", currentUpdate()),
      installUpdate: () => installUpdate(),
      showDownload,
    }),
  ]);
  if (config.rendererDevUrl) {
    await waitForRenderer(config.rendererDevUrl);
  }
  if (config.demo) {
    demo = makeDemo({
      demo: config.demo,
      apiUrl: config.apiUrl,
      webUrl: config.webUrl,
      hidden: config.hidden,
      jar,
      reload: reloadHome,
      changed: () => setMenu(menuCommands),
    });
    setMenu(menuCommands);
    if (!(await demo.launch())) {
      app.quit();
      return;
    }
  }
  openWindow(startPath);
  mark("window");
  window?.webContents.once("did-finish-load", () => {
    demo?.loaded();
    startUpdates(
      (state) => send("update", state),
      () => {
        if (window !== null) {
          saveResumePath(resumeFile, window.webContents.getURL());
        }
      }
    ).catch((error: unknown) =>
      console.error(`updates did not start: ${String(error)}`)
    );
    setTimeout(() => slack.sync(true), SLACK_SYNC_START_MS);
  });
  auth = desktopAuth;
  for (const url of queuedLinks.splice(0)) {
    await openDeepLink(url);
  }
};

if (config.hidden && process.platform === "darwin") {
  app.setActivationPolicy("accessory");
}

if (app.requestSingleInstanceLock()) {
  if (!config.hidden) {
    if (process.defaultApp && process.argv[1]) {
      app.setAsDefaultProtocolClient(config.scheme, process.execPath, [
        resolve(process.argv[1]),
      ]);
    } else {
      app.setAsDefaultProtocolClient(config.scheme);
    }
  }
  app.on("open-url", (event, url) => {
    event.preventDefault();
    openDeepLink(url);
  });
  app.on("second-instance", (_event, argv) => {
    focusWindow();
    const url = argv.find((arg) => arg.startsWith(`${config.scheme}:`));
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
