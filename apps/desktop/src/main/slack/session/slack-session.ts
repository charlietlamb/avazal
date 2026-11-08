import { randomUUID } from "node:crypto";
import { type Session, session } from "electron";
import {
  browserAgent,
  readOnlyBlocks,
  signInBlocks,
} from "../transport/request-policy";

export const SLACK_PARTITION = "persist:slack";
export const SLACK_ORIGIN = "https://app.slack.com";
const DESKTOP_HEADER = "x-avazal-desktop";
const WEBSOCKET_SCHEME = /^wss:/;

export interface SlackSession {
  readonly headers: Readonly<Record<string, string>>;
  readonly readOnly: Set<number>;
  readonly session: Session;
  readonly sheets: Set<number>;
}

const guardRequests = (slack: SlackSession, marker: string) => {
  slack.session.webRequest.onBeforeRequest((details, done) =>
    done({
      cancel:
        details.webContentsId !== undefined &&
        ((slack.readOnly.has(details.webContentsId) &&
          readOnlyBlocks(details.url, details.method)) ||
          (slack.sheets.has(details.webContentsId) &&
            signInBlocks(details.url))),
    })
  );

  slack.session.webRequest.onBeforeSendHeaders((details, done) => {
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
};

export const openSlackSession = (): SlackSession => {
  const slackSession = session.fromPartition(SLACK_PARTITION);
  slackSession.setPermissionRequestHandler((_contents, _permission, done) =>
    done(false)
  );
  slackSession.setPermissionCheckHandler(() => false);
  slackSession.setUserAgent(browserAgent(slackSession.getUserAgent()));
  slackSession
    .clearStorageData({ storages: ["serviceworkers"] })
    .catch(() => undefined);
  const marker = randomUUID();
  const slack: SlackSession = {
    headers: { [DESKTOP_HEADER]: marker },
    readOnly: new Set(),
    session: slackSession,
    sheets: new Set(),
  };
  guardRequests(slack, marker);
  return slack;
};

export const socketHeaders = async (slack: SlackSession, url: string) => {
  const cookies = await slack.session.cookies.get({
    url: url.replace(WEBSOCKET_SCHEME, "https:"),
  });
  return {
    cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; "),
    origin: SLACK_ORIGIN,
    "user-agent": slack.session.getUserAgent(),
  };
};
