import type { ProviderLink, ProviderTarget } from "../../providers/link";
import { slackConversationUrl, slackFileUrl } from "../../refs/parsers/slack";
import { parseSlackLink } from "./link";

const FILE = /^\/(docs|lists)\/(T[A-Z0-9]+)\/(F[A-Z0-9]+)/;
const SLACK_HOST = /^(?:[a-z0-9-]+\.)?(?:enterprise\.)?slack\.com$/;

const app = (route: string, params: Record<string, string | null>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null) {
      query.set(key, value);
    }
  }
  return `slack://${route}?${query.toString()}`;
};

const messageWebUrl = (
  channel: string,
  message: string,
  thread: string | null
) => {
  const url = slackConversationUrl("app", channel, message);
  return thread === null || thread === message
    ? url
    : `${url}?${new URLSearchParams({ thread_ts: thread, cid: channel })}`;
};

/* app.slack.com/client never hands off to the desktop app; app_redirect, archives, docs and lists pages do. */
export const slackLinkOut = (
  team: string,
  target: ProviderTarget
): ProviderLink => {
  switch (target._tag) {
    case "Workspace":
      return {
        appUrl: app("open", { team }),
        webUrl: `https://app.slack.com/client/${team}`,
      };
    case "Conversation":
      return {
        appUrl: app("channel", { team, id: target.conversationId }),
        webUrl: `https://slack.com/app_redirect?${new URLSearchParams({ team, channel: target.conversationId })}`,
      };
    case "Message":
      return {
        appUrl: app("channel", {
          team,
          id: target.conversationId,
          message: target.messageId,
          thread_ts:
            target.threadId === target.messageId ? null : target.threadId,
        }),
        webUrl: messageWebUrl(
          target.conversationId,
          target.messageId,
          target.threadId
        ),
      };
    case "Canvas":
      return {
        appUrl: app("file", { team, id: target.fileId }),
        webUrl: slackFileUrl(team, target.fileId),
      };
    case "List":
      return {
        appUrl: app("list", { team, id: target.fileId }),
        webUrl: `https://app.slack.com/lists/${team}/${target.fileId}`,
      };
    default:
      return target satisfies never;
  }
};

const fileTarget = (url: URL) => {
  const [, kind, team, fileId] = FILE.exec(url.pathname) ?? [];
  if (!(SLACK_HOST.test(url.hostname) && team && fileId)) {
    return null;
  }
  return slackLinkOut(team, {
    _tag: kind === "lists" ? "List" : "Canvas",
    fileId,
  }).appUrl;
};

const conversationTarget = (raw: string) => {
  const link = parseSlackLink(raw);
  if (!(link?.team && link.channel)) {
    return null;
  }
  return slackLinkOut(
    link.team,
    link.message === null
      ? { _tag: "Conversation", conversationId: link.channel }
      : {
          _tag: "Message",
          conversationId: link.channel,
          messageId: link.message,
          threadId: link.thread,
        }
  ).appUrl;
};

export const slackAppUrl = (raw: string): string | null => {
  if (!URL.canParse(raw)) {
    return null;
  }
  const url = new URL(raw);
  if (url.protocol === "slack:") {
    return raw;
  }
  if (url.protocol !== "https:") {
    return null;
  }
  return fileTarget(url) ?? conversationTarget(raw);
};
