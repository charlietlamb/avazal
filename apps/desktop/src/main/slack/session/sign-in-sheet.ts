import type {
  SlackSignInOutcome,
  SlackSignInRequest,
} from "@avazal/schema/desktop/desktop";
import type { BrowserWindow } from "electron";
import {
  delay,
  destroyWindow,
  guardNavigation,
  slackWindow,
} from "../slack-window";
import { signedInPage, signInAllows } from "../transport/request-policy";
import { CLOSE_BUTTON, CLOSE_URL, preparePage } from "./sign-in-scripts";
import type { SlackSession } from "./slack-session";
import { workspaceUrl } from "./slack-token";

const SHOW_FALLBACK_MS = 5000;
const SIGN_IN_TIMEOUT_MS = 15 * 60 * 1000;
const WARM_TTL_MS = 10 * 60 * 1000;
const PREPARE_TRIES = 40;
const PREPARE_POLL_MS = 250;
const signInUrl = (domain: string | null) =>
  workspaceUrl(domain) ?? "https://slack.com/signin";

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

interface Sheet {
  readonly rendered: Promise<void>;
  readonly window: BrowserWindow;
}

export interface OpenSheet {
  readonly done: Promise<SlackSignInOutcome>;
  readonly window: BrowserWindow;
}

export const makeSignInSheets = (
  slack: SlackSession,
  parent: () => BrowserWindow | null
) => {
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
    destroyWindow(warm.sheet.window);
    warm = null;
  };

  const openSheet = (domain: string | null): Sheet => {
    const owner = parent();
    const window = slackWindow(
      owner === null || owner.isDestroyed() ? null : owner
    );
    guardNavigation(window, (url) => signInAllows(url) && !signedInPage(url));
    const contents = window.webContents;
    contents.on("will-navigate", (event, url) => {
      if (url === CLOSE_URL) {
        event.preventDefault();
        window.close();
      }
    });
    contents.on("before-input-event", (event, input) => {
      if (input.type === "keyDown" && input.key === "Escape") {
        event.preventDefault();
        window.close();
      }
    });
    contents.on("dom-ready", () => {
      contents.executeJavaScript(CLOSE_BUTTON, true).catch(() => undefined);
    });
    const contentsId = contents.id;
    slack.sheets.add(contentsId);
    window.once("closed", () => slack.sheets.delete(contentsId));
    const rendered = Promise.race([
      new Promise<void>((resolve) => {
        window.once("ready-to-show", () => resolve());
        contents.once("did-fail-load", () => resolve());
      }),
      delay(SHOW_FALLBACK_MS),
    ]).then(() => undefined);
    contents.loadURL(signInUrl(domain)).catch(() => undefined);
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

  const signInFailed = (error: unknown) => {
    console.error(`slack sign-in token failed: ${String(error)}`);
    return false;
  };

  const open = (
    { domain, email }: SlackSignInRequest,
    needed: Promise<boolean>,
    arrived: () => Promise<boolean>
  ): OpenSheet => {
    const { rendered, window } = takeSheet(domain);
    Promise.all([rendered, needed]).then(([, show]) => {
      if (show && !window.isDestroyed()) {
        window.show();
      }
    });
    const minted = async (): Promise<SlackSignInOutcome> =>
      (await arrived().catch(signInFailed)) ? "signed_in" : "failed";
    const done = new Promise<SlackSignInOutcome>((resolve) => {
      let settled = false;
      const finish = async (ended: Exclude<SlackSignInOutcome, "failed">) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        destroyWindow(window);
        resolve(ended === "signed_in" ? await minted() : ended);
      };
      const timer = setTimeout(() => finish("timed_out"), SIGN_IN_TIMEOUT_MS);
      const arrive = (_event: Electron.Event, url: string) => {
        if (signedInPage(url)) {
          finish("signed_in");
        }
      };
      window.webContents.on("will-navigate", arrive);
      window.webContents.on("will-redirect", arrive);
      window.on("closed", () => finish("cancelled"));
      window.webContents.on("dom-ready", () => fillEmail(window, email));
      fillEmail(window, email);
    });
    return { window, done };
  };

  const prepare = (domain: string | null) => {
    if (warmFor(domain)) {
      return;
    }
    dropWarm();
    warm = {
      domain,
      sheet: openSheet(domain),
      timer: setTimeout(dropWarm, WARM_TTL_MS),
    };
  };

  return { dropWarm, open, prepare };
};
