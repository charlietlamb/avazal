import { DESKTOP_RETURN_PATH } from "@avazal/schema/desktop-bridge";
import { BrowserWindow, net, type Session, session } from "electron";
import type { SlackResponse } from "./web-api";

const SLACK_PARTITION = "persist:slack";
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
  readonly post: (
    method: string,
    body: URLSearchParams
  ) => Promise<SlackResponse>;
  readonly refresh: (teamId: string) => Promise<string | null>;
  readonly session: Session;
  readonly token: (teamId: string) => Promise<string | null>;
}

const FAILED: SlackResponse = {
  ok: false,
  status: 0,
  json: null,
  retryAfterMs: null,
};

const retryAfterMs = (header: string | string[] | undefined) => {
  const value = Number(Array.isArray(header) ? header[0] : header);
  return Number.isFinite(value) && value >= 0 ? value * 1000 : null;
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const parseUrl = (url: string) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

const SLACK_REQUESTS = ["https://*.slack.com/*", "wss://*.slack.com/*"];
const API_METHOD = /^\/api\/([\w.]+)$/;
const SIDE_EFFECT_METHOD =
  /^(mark|view|set|join|leave|open|close|create|update|delete|add|remove|post|send|invite|kick|archive|unarchive|rename|pin|unpin|star|unstar|share|end)/i;

const hasSideEffect = (url: string) => {
  const parsed = parseUrl(url);
  if (parsed === null) {
    return true;
  }
  if (parsed.protocol === "wss:") {
    return true;
  }
  const method = parsed.pathname.match(API_METHOD)?.[1];
  return (
    method !== undefined &&
    SIDE_EFFECT_METHOD.test(method.split(".").at(-1) ?? "")
  );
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
  const readOnly = new Set<number>();
  slackSession.webRequest.onBeforeRequest(
    { urls: SLACK_REQUESTS },
    (details, done) =>
      done({
        cancel:
          details.webContentsId !== undefined &&
          readOnly.has(details.webContentsId) &&
          hasSideEffect(details.url),
      })
  );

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
        resolve(FAILED);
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
          resolve({
            ok: status >= 200 && status < 300,
            status,
            json,
            retryAfterMs: retryAfterMs(response.headers["retry-after"]),
          });
        });
      });
      request.on("error", () => {
        clearTimeout(timer);
        resolve(FAILED);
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
        backgroundThrottling: show,
      },
    });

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

  const openTokenWindow = async (teamId: string): Promise<string | null> => {
    const window = makeWindow(false);
    const contentsId = window.webContents.id;
    readOnly.add(contentsId);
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
      readOnly.delete(contentsId);
      if (!window.isDestroyed()) {
        window.destroy();
      }
    }
  };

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

  const token = async (teamId: string) =>
    tokens.get(teamId) ?? (await fetchToken(teamId));

  const refresh = (teamId: string) => {
    tokens.delete(teamId);
    return fetchToken(teamId);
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
    window.on("closed", () => {
      finish(false);
    });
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
    await window.webContents.loadURL(linkUrl).catch(() => undefined);
  };

  return { session: slackSession, connect, post, token, refresh };
};
