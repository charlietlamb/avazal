import { plainText } from "../sources/slack/mapping/text-signals";
import type { Facts } from "./decide";
import { escapeMrkdwn, type FireFacts } from "./fire-text";

const short = (value: string, limit: number) => {
  const characters = Array.from(value);
  return characters.length <= limit
    ? value
    : `${characters
        .slice(0, limit - 1)
        .join("")
        .trimEnd()}…`;
};

export const safe = (value: string, limit: number) =>
  escapeMrkdwn(
    short(value.replace(/[*_`~\p{Bidi_Control}]/gu, "").trim(), limit)
  );

const channel = /^[a-z0-9_-]{1,80}$/;

export const slackOwnerText = (
  {
    reply,
    channelName,
    authorName,
    messageText,
  }: Pick<
    NonNullable<Facts["slack"]>,
    "reply" | "channelName" | "authorName" | "messageText"
  >,
  link: FireFacts["link"]
) => {
  const where =
    channelName !== undefined && channel.test(channelName)
      ? ` in #${channelName}`
      : " in Slack";
  const author = safe(authorName?.replace(/\s+/g, " ") ?? "", 60);
  const headline = author
    ? `${author} ${reply ? "replied" : "posted"}${where}`
    : `${reply ? "New reply" : "New"}${where}`;
  const excerpt = safe(
    plainText(messageText ?? "", () => undefined),
    180
  );
  return [
    headline,
    ...(excerpt === "" ? [] : [`> ${excerpt}`]),
    ...(link === undefined ? [] : [`<${link.url}|${link.label}>`]),
  ].join("\n");
};
