import type {
  SlackSignInOutcome,
  SlackSignInRequest,
} from "@avazal/schema/desktop/desktop";
import type { BrowserWindow, Session } from "electron";
import { makeSignInSheets, type OpenSheet } from "./session/sign-in-sheet";
import { openSlackSession, socketHeaders } from "./session/slack-session";
import { makeSlackTokens } from "./session/slack-token";
import { makeTokenWindows } from "./session/token-window";
import { destroyWindow } from "./slack-window";
import { makeInflight } from "./transport/inflight";
import { slackApiPost } from "./transport/slack-http";
import type { SlackResponse } from "./transport/slack-transport";

export interface SlackView {
  readonly clear: () => Promise<void>;
  readonly post: (
    method: string,
    body: URLSearchParams
  ) => Promise<SlackResponse>;
  readonly prepareSignIn: (domain: string | null) => void;
  readonly refresh: (teamId: string) => Promise<string | null>;
  readonly session: Session;
  readonly signIn: (request: SlackSignInRequest) => Promise<SlackSignInOutcome>;
  readonly socketHeaders: (
    url: string
  ) => Promise<Readonly<Record<string, string>>>;
  readonly token: (teamId: string) => Promise<string | null>;
}

export const createSlackView = ({
  parent,
}: {
  readonly parent: () => BrowserWindow | null;
}): SlackView => {
  const slack = openSlackSession();
  const windows = makeTokenWindows(slack);
  const tokens = makeSlackTokens(slack, windows);
  const sheets = makeSignInSheets(slack, parent);
  const signing = new Map<string, OpenSheet>();
  const starting = makeInflight<SlackSignInOutcome>();

  const clear = async () => {
    tokens.clear();
    sheets.dropWarm();
    for (const { window } of signing.values()) {
      destroyWindow(window);
    }
    windows.closeAll();
    await Promise.all([
      slack.session.clearStorageData(),
      slack.session.clearCache(),
    ]).catch((error: unknown) =>
      console.error(`slack storage not cleared: ${String(error)}`)
    );
  };

  const prepareSignIn = (domain: string | null) => {
    if (signing.size === 0) {
      sheets.prepare(domain);
    }
  };

  const openSignIn = async (request: SlackSignInRequest) => {
    if (request.fresh) {
      await clear();
    }
    const current = tokens.epoch();
    tokens.forget(request.teamId);
    const stored = request.fresh
      ? Promise.resolve(null)
      : tokens.stored(request.teamId);
    const sheet = sheets.open(
      request,
      stored.then((found) => found === null),
      async () => {
        tokens.thaw();
        return (await tokens.mint(request.teamId, request.domain)) !== null;
      }
    );
    signing.set(request.teamId, sheet);
    const finished = sheet.done.finally(() => {
      if (signing.get(request.teamId) === sheet) {
        signing.delete(request.teamId);
      }
    });
    const found = await stored;
    if (found === null) {
      return finished;
    }
    destroyWindow(sheet.window);
    if (!current()) {
      return "cancelled";
    }
    tokens.accept(request.teamId, found);
    return "signed_in";
  };

  const signIn = (request: SlackSignInRequest) => {
    const existing = signing.get(request.teamId);
    if (existing !== undefined && !existing.window.isDestroyed()) {
      if (existing.window.isVisible()) {
        existing.window.focus();
      }
      return existing.done;
    }
    return starting.run(request.teamId, () => openSignIn(request));
  };

  return {
    session: slack.session,
    clear,
    post: (method, body) => slackApiPost(slack, method, body),
    prepareSignIn,
    refresh: tokens.refresh,
    signIn,
    socketHeaders: (url) => socketHeaders(slack, url),
    token: tokens.token,
  };
};
