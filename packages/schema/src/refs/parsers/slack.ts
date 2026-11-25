import { parseSlackLink } from "../../chat/slack/link";
import type { ObjectRef } from "../object-ref";
import { httpsUrl } from "./url";

const FILE = /^\/(?:files\/[^/]+|docs\/[^/]+)\/(F[A-Z0-9]+)/;
const LIST = /^\/lists\/[^/]+\/(F[A-Z0-9]+)/;
const MEMBER = /^\/team\/(?:T[A-Z0-9]+\/)?([UW][A-Z0-9]+)\/?$/;
const HUDDLE = /^\/huddle\/[^/]+\/([CDG][A-Z0-9]+)/;
const CLIENT_THREAD =
  /^\/client\/[^/]+\/[^/]+\/thread\/([CDG][A-Z0-9]+)-(\d+\.\d+)/;
const SLACK_HOST = /(?:^|\.)slack\.com$/;
const RECORD = /^Rec[A-Z0-9]+$/;

export const slackConversationUrl = (
  domain: string,
  conversation: string,
  message: string | null
) =>
  `https://${domain}.slack.com/archives/${conversation}${message === null ? "" : `/p${message.replace(".", "")}`}`;

export const slackFileUrl = (team: string, fileId: string) =>
  `https://app.slack.com/docs/${team}/${fileId}`;

export const slackFilePageUrl = (fileId: string) =>
  `https://app.slack.com/files/_/${fileId}`;

export const slackFileDeepLink = (fileId: string) =>
  `slack://file?${new URLSearchParams({ id: fileId })}`;

export const slackListUrl = (
  team: string,
  fileId: string,
  item: string | null
) =>
  `https://app.slack.com/lists/${team}/${fileId}${item === null ? "" : `?record_id=${item}`}`;

export const slackMemberUrl = (team: string, member: string) =>
  `slack://user?${new URLSearchParams({ team, id: member })}`;

const CANVAS = /^\/docs\/[^/]+\/F[A-Z0-9]+/;

export const isSlackCanvasUrl = (raw: string) => {
  const url = httpsUrl(raw);
  return (
    url !== null && SLACK_HOST.test(url.hostname) && CANVAS.test(url.pathname)
  );
};

const listItem = (url: URL) => {
  const item = url.searchParams.get("record_id");
  return item !== null && RECORD.test(item) ? item : null;
};

const chatRef = (
  conversation: string,
  message: string | null = null,
  thread: string | null = null
): ObjectRef => ({ _tag: "ChatRef", conversation, message, thread });

const parseDeepLink = (url: URL): ObjectRef | null => {
  const id = url.searchParams.get("id");
  if (id === null) {
    return null;
  }
  switch (url.hostname) {
    case "channel":
      return chatRef(
        id,
        url.searchParams.get("message"),
        url.searchParams.get("thread_ts")
      );
    case "user":
      return { _tag: "ChatMember", member: id };
    case "file":
      return { _tag: "RemoteFile", provider: "slack", fileId: id };
    case "list":
      return { _tag: "ChatList", fileId: id, item: listItem(url) };
    default:
      return null;
  }
};

const parsePath = (url: URL): ObjectRef | null => {
  const fileId = FILE.exec(url.pathname)?.[1];
  if (fileId !== undefined) {
    return { _tag: "RemoteFile", provider: "slack", fileId };
  }
  const listId = LIST.exec(url.pathname)?.[1];
  if (listId !== undefined) {
    return { _tag: "ChatList", fileId: listId, item: listItem(url) };
  }
  const member = MEMBER.exec(url.pathname)?.[1];
  if (member !== undefined) {
    return { _tag: "ChatMember", member };
  }
  const huddle = HUDDLE.exec(url.pathname)?.[1];
  if (huddle !== undefined) {
    return chatRef(huddle);
  }
  const [, threadIn, thread] = CLIENT_THREAD.exec(url.pathname) ?? [];
  return threadIn && thread ? chatRef(threadIn, thread, thread) : null;
};

export const parseSlack = (raw: string): ObjectRef | null => {
  if (raw.startsWith("slack://") && URL.canParse(raw)) {
    return parseDeepLink(new URL(raw));
  }
  const url = httpsUrl(raw);
  if (url === null || !SLACK_HOST.test(url.hostname)) {
    return null;
  }
  const ref = parsePath(url);
  if (ref !== null) {
    return ref;
  }
  const link = parseSlackLink(raw);
  return link?.channel
    ? chatRef(link.channel, link.message, link.thread)
    : null;
};
