import { DESKTOP_RETURN_PATH } from "@avazal/schema/desktop-bridge";
import { BrowserWindow, net, type Session, session } from "electron";
import type { SlackRead } from "./sync";
import {
  readFollowedThreads,
  SlackAuthExpired,
  type SlackResponse,
} from "./web-api";

const SLACK_PARTITION = "persist:slack";
// The client path boots the signed-in workspace; the bare origin bounces to
// Slack's marketing site when there is no last-workspace context.
const SLACK_CLIENT_URL = "https://app.slack.com/client";
const SLACK_API = "https://app.slack.com/api/";
const REQUEST_TIMEOUT_MS = 10_000;
const LOAD_TIMEOUT_MS = 15_000;
const TOKEN_TRIES = 20;
const TOKEN_POLL_MS = 500;
const MINT_TRIES = 25;
const MINT_POLL_MS = 1000;
const CONNECT_TIMEOUT_MS = 15 * 60 * 1000;

type ConnectResult = "connected" | "failed";

interface ConnectRequest {
  readonly appOrigins: readonly string[];
  readonly callbackPath: string;
  readonly errorPath: string;
  readonly linkUrl: string;
  readonly onResult: (result: ConnectResult) => void;
}

export interface SlackView {
  readonly connect: (request: ConnectRequest) => Promise<void>;
  readonly read: (teamId: string) => Promise<SlackRead>;
  readonly session: Session;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const parseUrl = (url: string) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

const tokenExpr = (teamId: string) =>
  `(JSON.parse(localStorage.getItem('localConfig_v2')||'{}').teams||{})[${JSON.stringify(teamId)}]?.token || null`;
const TEAMS_EXPR =
  "Object.keys((JSON.parse(localStorage.getItem('localConfig_v2')||'{}').teams)||{})";

export const createSlackView = (): SlackView => {
  const slackSession = session.fromPartition(SLACK_PARTITION);
  slackSession.setPermissionRequestHandler((_contents, _permission, done) =>
    done(false)
  );
  slackSession.setPermissionCheckHandler(() => false);
  const tokens = new Map<string, string>();
  const pending = new Map<string, Promise<string | null>>();

  // Steady-state reads go through the main process with the partition's cookies
  // and the cached workspace token — no Slack renderer window is kept alive.
  const post = (method: string, body: URLSearchParams) =>
    new Promise<SlackResponse>((resolve) => {
      const request = net.request({
        method: "POST",
        url: SLACK_API + method,
        session: slackSession,
        useSessionCookies: true,
      });
      request.setHeader("content-type", "application/x-www-form-urlencoded");
      let out = "";
      const timer = setTimeout(() => {
        request.abort();
        resolve({ ok: false, status: 0, json: null });
      }, REQUEST_TIMEOUT_MS);
      request.on("response", (response) => {
        response.on("data", (chunk) => {
          out += chunk;
        });
        response.on("end", () => {
          clearTimeout(timer);
          let json: unknown = null;
          try {
            json = JSON.parse(out);
          } catch {
            json = null;
          }
          const status = response.statusCode ?? 0;
          resolve({ ok: status >= 200 && status < 300, status, json });
        });
      });
      request.on("error", () => {
        clearTimeout(timer);
        resolve({ ok: false, status: 0, json: null });
      });
      request.write(body.toString());
      request.end();
    });

  const makeWindow = (show: boolean) =>
    new BrowserWindow({
      show,
      width: 1180,
      height: 820,
      title: "Connect Slack",
      webPreferences: {
        partition: SLACK_PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
        backgroundThrottling: false,
      },
    });

  // loadURL can take ~30s to report ERR_TIMED_OUT on a slow network; bound it so
  // a failed client boot fails fast instead of blocking the sync.
  const loadClient = (window: BrowserWindow) =>
    Promise.race([
      window.webContents.loadURL(SLACK_CLIENT_URL).catch(() => undefined),
      delay(LOAD_TIMEOUT_MS),
    ]);

  const readString = (window: BrowserWindow, expr: string) =>
    window.webContents.executeJavaScript(expr, true).catch(() => null);

  const cacheTokens = async (window: BrowserWindow) => {
    const teams = await readString(window, TEAMS_EXPR);
    const list = Array.isArray(teams)
      ? teams.filter((team): team is string => typeof team === "string")
      : [];
    for (const teamId of list) {
      const token = await readString(window, tokenExpr(teamId));
      if (typeof token === "string") {
        tokens.set(teamId, token);
      }
    }
    return list.length;
  };

  // Transient window: boot the client just long enough to read a fresh token,
  // then destroy it so no renderer lingers.
  const openTokenWindow = async (teamId: string): Promise<string | null> => {
    const window = makeWindow(false);
    try {
      await loadClient(window);
      for (let i = 0; i < TOKEN_TRIES; i++) {
        if (window.isDestroyed()) {
          return null;
        }
        await cacheTokens(window);
        const token = tokens.get(teamId);
        if (token) {
          return token;
        }
        await delay(TOKEN_POLL_MS);
      }
      return null;
    } finally {
      if (!window.isDestroyed()) {
        window.destroy();
      }
    }
  };

  // Coalesce concurrent fetches for the same workspace onto one window.
  const fetchToken = (teamId: string): Promise<string | null> => {
    const existing = pending.get(teamId);
    if (existing) {
      return existing;
    }
    const inflight = openTokenWindow(teamId).finally(() =>
      pending.delete(teamId)
    );
    pending.set(teamId, inflight);
    return inflight;
  };

  const read = async (teamId: string): Promise<SlackRead> => {
    let token = tokens.get(teamId) ?? (await fetchToken(teamId));
    if (!token) {
      return { ok: false, error: "signed_out" };
    }
    try {
      return await readFollowedThreads(post, token);
    } catch (error) {
      if (!(error instanceof SlackAuthExpired)) {
        return { ok: false, error: "read_failed" };
      }
      tokens.delete(teamId);
      token = await fetchToken(teamId);
      if (!token) {
        return { ok: false, error: "signed_out" };
      }
      try {
        return await readFollowedThreads(post, token);
      } catch {
        return { ok: false, error: "auth" };
      }
    }
  };

  const mintWebSession = async (window: BrowserWindow) => {
    await loadClient(window);
    for (let i = 0; i < MINT_TRIES; i++) {
      if (window.isDestroyed()) {
        return 0;
      }
      if ((await cacheTokens(window)) > 0) {
        return tokens.size;
      }
      await delay(MINT_POLL_MS);
    }
    return 0;
  };

  const connect = async ({
    linkUrl,
    appOrigins,
    callbackPath,
    errorPath,
    onResult,
  }: ConnectRequest) => {
    const window = makeWindow(true);
    window.focus();
    let settled = false;
    const finish = async (linked: boolean) => {
      if (settled) {
        return;
      }
      settled = true;
      if (!window.isDestroyed()) {
        window.webContents.off("did-navigate", onNavigate);
      }
      const teams =
        linked && !window.isDestroyed() ? await mintWebSession(window) : 0;
      if (!window.isDestroyed()) {
        window.destroy();
      }
      onResult(teams > 0 ? "connected" : "failed");
    };
    // If the user closes the window, resolve now instead of hanging until the
    // connect timeout.
    window.on("closed", () => {
      finish(false);
    });
    // Better Auth returns to the desktop return path (then the app's callback
    // or error path). Any of them means the OAuth leg finished; minting the web
    // session decides whether the connect actually succeeded.
    const returnPaths = new Set([DESKTOP_RETURN_PATH, callbackPath, errorPath]);
    function onNavigate(_event: Electron.Event, url: string) {
      const parsed = parseUrl(url);
      if (parsed === null || !appOrigins.includes(parsed.origin)) {
        return;
      }
      if (returnPaths.has(parsed.pathname)) {
        finish(true);
      }
    }
    window.webContents.on("did-navigate", onNavigate);
    setTimeout(() => finish(false), CONNECT_TIMEOUT_MS);
    // Redirect chains make loadURL reject with ERR_ABORTED mid-flow; the
    // navigation handler and timeout decide the outcome, not this promise.
    await window.webContents.loadURL(linkUrl).catch(() => undefined);
  };

  return { session: slackSession, read, connect };
};
