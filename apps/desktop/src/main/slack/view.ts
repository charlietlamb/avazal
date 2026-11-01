import { randomUUID } from "node:crypto";
import type { SlackSignInRequest } from "@avazal/schema/desktop";
import { BrowserWindow, net, type Session, session } from "electron";
import { slackTeams, slackTokenFor } from "./local-config";
import {
  isSlackPage,
  readOnlyBlocks,
  signedInPage,
  signInAllows,
} from "./request-policy";
import type { SlackResponse } from "./web-api";

const SLACK_PARTITION = "persist:slack";
const SLACK_ORIGIN = "https://app.slack.com";
const SLACK_CLIENT_URL = `${SLACK_ORIGIN}/client`;
const SLACK_STATIC_URL = `${SLACK_ORIGIN}/robots.txt`;
const SLACK_API = `${SLACK_ORIGIN}/api/`;
const DESKTOP_HEADER = "x-avazal-desktop";
const REQUEST_TIMEOUT_MS = 10_000;
const LOAD_TIMEOUT_MS = 15_000;
const TOKEN_TRIES = 20;
const TOKEN_POLL_MS = 500;
const MINT_TRIES = 100;
const MINT_POLL_MS = 250;
const BOOT_TIMEOUT_MS = 5000;
const BOOT_TOKEN = /"api_token":"(xoxc-[^"]+)"/;
const SIGN_IN_TIMEOUT_MS = 15 * 60 * 1000;
const WARM_TTL_MS = 10 * 60 * 1000;
const MISS_TTL_MS = 15 * 60 * 1000;
const CONFIG_EXPR = `location.origin === ${JSON.stringify(SLACK_ORIGIN)} ? localStorage.getItem('localConfig_v2') : null`;

export interface SlackView {
  readonly clear: () => Promise<void>;
  readonly post: (
    method: string,
    body: URLSearchParams
  ) => Promise<SlackResponse>;
  readonly prepareSignIn: (domain: string | null) => void;
  readonly refresh: (teamId: string) => Promise<string | null>;
  readonly session: Session;
  readonly signIn: (request: SlackSignInRequest) => Promise<boolean>;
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

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const signInUrl = (domain: string | null) =>
  domain === null ? "https://slack.com/signin" : `https://${domain}.slack.com/`;

const PREPARE_TRIES = 40;
const PREPARE_POLL_MS = 250;

const preparePage = (email: string | null) => `(() => {
  document.getElementById("onetrust-reject-all-handler")?.click();
  const email = ${JSON.stringify(email)};
  const input = document.querySelector('[data-qa="email_field"]');
  if (email === null || !(input instanceof HTMLInputElement)) {
    return false;
  }
  if (input.value === "") {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(input, email);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.focus();
  }
  return input.value === email;
})()`;

const guardNavigation = (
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

export const createSlackView = ({
  parent,
}: {
  readonly parent: () => BrowserWindow | null;
}): SlackView => {
  const slackSession = session.fromPartition(SLACK_PARTITION);
  slackSession.setPermissionRequestHandler((_contents, _permission, done) =>
    done(false)
  );
  slackSession.setPermissionCheckHandler(() => false);
  slackSession
    .clearStorageData({ storages: ["serviceworkers"] })
    .catch(() => undefined);
  const marker = randomUUID();
  const tokens = new Map<string, string>();
  const cooling = new Map<string, number>();
  const pending = new Map<string, Promise<string | null>>();
  const readOnly = new Set<number>();
  const tokenWindows = new Set<BrowserWindow>();
  let generation = 0;

  slackSession.webRequest.onBeforeRequest((details, done) =>
    done({
      cancel:
        details.webContentsId !== undefined &&
        readOnly.has(details.webContentsId) &&
        readOnlyBlocks(details.url, details.method),
    })
  );

  slackSession.webRequest.onBeforeSendHeaders((details, done) => {
    const tagName = Object.keys(details.requestHeaders).find(
      (name) => name.toLowerCase() === DESKTOP_HEADER
    );
    const ours =
      tagName !== undefined && details.requestHeaders[tagName] === marker;
    if (details.webContentsId === undefined && !ours) {
      done({ cancel: true });
      return;
    }
    if (tagName === undefined) {
      done({});
      return;
    }
    const requestHeaders = { ...details.requestHeaders };
    delete requestHeaders[tagName];
    done({ requestHeaders });
  });

  const bootToken = (domain: string | null) =>
    new Promise<string | null>((resolve) => {
      if (domain === null) {
        resolve(null);
        return;
      }
      let settled = false;
      const settle = (found: string | null) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(found);
      };
      const request = net.request({
        method: "GET",
        url: signInUrl(domain),
        session: slackSession,
        useSessionCookies: true,
      });
      const timer = setTimeout(() => {
        request.abort();
        settle(null);
      }, BOOT_TIMEOUT_MS);
      request.setHeader(DESKTOP_HEADER, marker);
      let page = "";
      request.on("response", (response) => {
        response.on("data", (chunk) => {
          page += chunk;
        });
        response.on("end", () => settle(BOOT_TOKEN.exec(page)?.[1] ?? null));
        response.on("aborted", () => settle(null));
        response.on("error", () => settle(null));
      });
      request.on("abort", () => settle(null));
      request.on("error", () => settle(null));
      request.end();
    });

  const post = (method: string, body: URLSearchParams) =>
    new Promise<SlackResponse>((resolve) => {
      let settled = false;
      const settle = (response: SlackResponse) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(response);
      };
      const request = net.request({
        method: "POST",
        url: SLACK_API + method,
        session: slackSession,
        useSessionCookies: true,
      });
      const timer = setTimeout(() => {
        request.abort();
        settle(FAILED);
      }, REQUEST_TIMEOUT_MS);
      request.setHeader("content-type", "application/x-www-form-urlencoded");
      request.setHeader(DESKTOP_HEADER, marker);
      let out = "";
      request.on("response", (response) => {
        response.on("data", (chunk) => {
          out += chunk;
        });
        response.on("end", () => {
          const status = response.statusCode ?? 0;
          settle({
            ok: status >= 200 && status < 300,
            status,
            json: parseJson(out),
            retryAfterMs: retryAfterMs(response.headers["retry-after"]),
          });
        });
        response.on("aborted", () => settle(FAILED));
        response.on("error", () => settle(FAILED));
      });
      request.on("abort", () => settle(FAILED));
      request.on("error", () => settle(FAILED));
      request.write(body.toString());
      request.end();
    });

  const makeWindow = (sheetOf: BrowserWindow | null) =>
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

  const load = (window: BrowserWindow, url: string) =>
    Promise.race([
      window.webContents.loadURL(url).catch(() => undefined),
      delay(LOAD_TIMEOUT_MS),
    ]);

  const readTeams = async (window: BrowserWindow) => {
    if (window.isDestroyed()) {
      return slackTeams(null);
    }
    const raw: unknown = await window.webContents
      .executeJavaScript(CONFIG_EXPR, true)
      .catch(() => null);
    return slackTeams(raw);
  };

  const withTokenWindow = async <A>(
    use: (window: BrowserWindow) => Promise<A>
  ) => {
    const window = makeWindow(null);
    const contentsId = window.webContents.id;
    readOnly.add(contentsId);
    tokenWindows.add(window);
    window.webContents.setAudioMuted(true);
    guardNavigation(window, isSlackPage);
    try {
      return await use(window);
    } finally {
      tokenWindows.delete(window);
      if (!window.isDestroyed()) {
        window.destroy();
      }
      readOnly.delete(contentsId);
    }
  };

  const pollTeams = async <A>(
    window: BrowserWindow,
    tries: number,
    pollMs: number,
    found: (teams: ReturnType<typeof slackTeams>) => A | null
  ) => {
    const fromStatic = await load(window, SLACK_STATIC_URL).then(async () =>
      found(await readTeams(window))
    );
    if (fromStatic !== null) {
      return fromStatic;
    }
    await load(window, SLACK_CLIENT_URL);
    for (let i = 0; i < tries; i++) {
      if (window.isDestroyed()) {
        return null;
      }
      const result = found(await readTeams(window));
      if (result !== null) {
        return result;
      }
      await delay(pollMs);
    }
    return null;
  };

  const fetchToken = (teamId: string): Promise<string | null> => {
    const existing = pending.get(teamId);
    if (existing) {
      return existing;
    }
    const started = generation;
    const inflight = withTokenWindow((window) =>
      pollTeams(window, TOKEN_TRIES, TOKEN_POLL_MS, (teams) =>
        slackTokenFor(teams, teamId)
      )
    )
      .catch(() => null)
      .then((found) => {
        if (started !== generation) {
          return null;
        }
        if (found === null) {
          cooling.set(teamId, Date.now() + MISS_TTL_MS);
        } else {
          tokens.set(teamId, found);
        }
        return found;
      })
      .finally(() => pending.delete(teamId));
    pending.set(teamId, inflight);
    return inflight;
  };

  const isCooling = (teamId: string) => (cooling.get(teamId) ?? 0) > Date.now();

  const token = async (teamId: string) => {
    const cached = tokens.get(teamId);
    if (cached !== undefined) {
      return cached;
    }
    return isCooling(teamId) ? null : await fetchToken(teamId);
  };

  const refresh = (teamId: string) => {
    tokens.delete(teamId);
    if (isCooling(teamId)) {
      return Promise.resolve(null);
    }
    cooling.set(teamId, Date.now() + MISS_TTL_MS);
    return fetchToken(teamId);
  };

  const mintToken = async (teamId: string, domain: string | null) => {
    const found =
      (await bootToken(domain)) ??
      (await withTokenWindow((window) =>
        pollTeams(window, MINT_TRIES, MINT_POLL_MS, (teams) =>
          slackTokenFor(teams, teamId)
        )
      ).catch(() => null));
    if (found !== null) {
      tokens.set(teamId, found);
    }
    return found;
  };

  interface Sheet {
    readonly rendered: Promise<void>;
    readonly window: BrowserWindow;
  }

  let warm: {
    domain: string | null;
    sheet: Sheet;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  const dropWarm = () => {
    if (warm === null) {
      return;
    }
    clearTimeout(warm.timer);
    if (!warm.sheet.window.isDestroyed()) {
      warm.sheet.window.destroy();
    }
    warm = null;
  };

  const openSheet = (domain: string | null): Sheet => {
    const owner = parent();
    const window = makeWindow(
      owner === null || owner.isDestroyed() ? null : owner
    );
    guardNavigation(window, (url) => signInAllows(url) && !signedInPage(url));
    const rendered = new Promise<void>((resolve) =>
      window.once("ready-to-show", () => resolve())
    );
    window.webContents.loadURL(signInUrl(domain)).catch(() => undefined);
    return { rendered, window };
  };

  const warmFor = (domain: string | null) =>
    warm !== null && warm.domain === domain && !warm.sheet.window.isDestroyed();

  const takeSheet = (domain: string | null) => {
    if (warm !== null && warmFor(domain)) {
      const { sheet } = warm;
      clearTimeout(warm.timer);
      warm = null;
      return sheet;
    }
    dropWarm();
    return openSheet(domain);
  };

  const clear = async () => {
    generation += 1;
    dropWarm();
    tokens.clear();
    cooling.clear();
    for (const window of tokenWindows) {
      if (!window.isDestroyed()) {
        window.destroy();
      }
    }
    await Promise.all([
      slackSession.clearStorageData(),
      slackSession.clearCache(),
    ]).catch(() => undefined);
  };

  const storedToken = (teamId: string) =>
    withTokenWindow(async (window) => {
      await load(window, SLACK_STATIC_URL);
      return slackTokenFor(await readTeams(window), teamId);
    }).catch(() => null);

  let signingIn: { window: BrowserWindow; done: Promise<boolean> } | null =
    null;

  const fillEmail = async (window: BrowserWindow, email: string | null) => {
    for (let attempt = 0; attempt < PREPARE_TRIES; attempt++) {
      if (window.isDestroyed()) {
        return;
      }
      const ready = await window.webContents
        .executeJavaScript(preparePage(email), true)
        .then((filled: unknown) => filled === true)
        .catch(() => false);
      if (ready) {
        return;
      }
      await delay(PREPARE_POLL_MS);
    }
  };

  const awaitSignIn = (
    { teamId, domain, email }: SlackSignInRequest,
    needed: Promise<boolean>
  ) => {
    const { rendered, window } = takeSheet(domain);
    Promise.all([rendered, needed]).then(([, show]) => {
      if (show && !window.isDestroyed()) {
        window.show();
      }
    });
    const done = new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = async (arrived: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        if (!window.isDestroyed()) {
          window.destroy();
        }
        if (!arrived) {
          resolve(false);
          return;
        }
        cooling.clear();
        resolve((await mintToken(teamId, domain)) !== null);
      };
      const timer = setTimeout(() => finish(false), SIGN_IN_TIMEOUT_MS);
      const arrive = (_event: Electron.Event, url: string) => {
        if (signedInPage(url)) {
          finish(true);
        }
      };
      window.webContents.on("will-navigate", arrive);
      window.webContents.on("will-redirect", arrive);
      window.on("closed", () => finish(false));
      window.webContents.on("dom-ready", () => fillEmail(window, email));
      fillEmail(window, email);
    });
    return { window, done };
  };

  const prepareSignIn = (domain: string | null) => {
    if (signingIn !== null || warmFor(domain)) {
      return;
    }
    dropWarm();
    warm = {
      domain,
      sheet: openSheet(domain),
      timer: setTimeout(dropWarm, WARM_TTL_MS),
    };
  };

  const signIn = async (request: SlackSignInRequest) => {
    if (signingIn !== null && !signingIn.window.isDestroyed()) {
      signingIn.window.focus();
      return signingIn.done;
    }
    if (request.fresh) {
      await clear();
    }
    tokens.delete(request.teamId);
    const stored = request.fresh
      ? Promise.resolve(null)
      : storedToken(request.teamId);
    const current = awaitSignIn(
      request,
      stored.then((found) => found === null)
    );
    signingIn = current;
    const finished = current.done.finally(() => {
      if (signingIn === current) {
        signingIn = null;
      }
    });
    const found = await stored;
    if (found === null) {
      return finished;
    }
    tokens.set(request.teamId, found);
    cooling.delete(request.teamId);
    if (!current.window.isDestroyed()) {
      current.window.destroy();
    }
    return true;
  };

  return {
    session: slackSession,
    clear,
    post,
    prepareSignIn,
    refresh,
    signIn,
    token,
  };
};
