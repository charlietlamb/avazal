import { parseSlackLink } from "../../slack-link";
import type { ObjectRef } from "../object-ref";
import { httpsUrl } from "./url";

const FILE = /^\/(?:files\/[^/]+|docs\/[^/]+)\/(F[A-Z0-9]+)/;
const SLACK_HOST = /(?:^|\.)slack\.com$/;

export const slackConversationUrl = (
  domain: string,
  conversation: string,
  message: string | null
) =>
  `https://${domain}.slack.com/archives/${conversation}${message === null ? "" : `/p${message.replace(".", "")}`}`;

export const slackFileUrl = (team: string, fileId: string) =>
  `https://app.slack.com/docs/${team}/${fileId}`;

export const parseSlack = (raw: string): ObjectRef | null => {
  const url = httpsUrl(raw);
  if (url === null || !SLACK_HOST.test(url.hostname)) {
    return null;
  }
  const fileId = FILE.exec(url.pathname)?.[1];
  if (fileId !== undefined) {
    return { _tag: "RemoteFile", provider: "slack", fileId };
  }
  const link = parseSlackLink(raw);
  return link?.channel
    ? {
        _tag: "ChatRef",
        conversation: link.channel,
        message: link.message,
        thread: link.thread,
      }
    : null;
};
