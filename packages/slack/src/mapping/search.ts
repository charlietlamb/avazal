import type {
  ProviderSearchQuery,
  RecentRequest,
  SearchMatch,
} from "@avazal/chat/ports/chat-provider-types";
import type { SearchHas } from "@avazal/schema/chat/api/search";
import { Option, Schema } from "effect";
import { SlackMessage } from "../schemas/messages/message";
import { SearchHit } from "../schemas/responses";
import { toId } from "./ids";
import { messageAuthor } from "./messages/author";
import { messageContent } from "./messages/message-content";
import { mrkdwnToRichText } from "./mrkdwn/mrkdwn";
import { isTs, tsToDate } from "./ts";

const HAS_MODIFIERS: Readonly<Record<SearchHas, string>> = {
  link: "has:link",
  file: "has:file",
  reaction: "has:reaction",
  pin: "has:pin",
};

const DAY = 86_400_000;

const isoDay = (at: Date) => at.toISOString().slice(0, 10);

export const decodeSearchHit = Schema.decodeUnknownOption(SearchHit);
const decodeMessage = Schema.decodeUnknownOption(SlackMessage);

export const slackSearchQuery = (query: ProviderSearchQuery): string =>
  [
    query.text.trim(),
    query.conversationId === null ? null : `in:<#${query.conversationId}>`,
    query.fromMemberId === null ? null : `from:<@${query.fromMemberId}>`,
    query.after === null
      ? null
      : `after:${isoDay(new Date(query.after.getTime() - DAY))}`,
    query.before === null ? null : `before:${isoDay(query.before)}`,
    query.has === null ? null : HAS_MODIFIERS[query.has],
  ]
    .filter((part): part is string => part !== null && part !== "")
    .join(" ");

export const recentQuery = (request: RecentRequest): string =>
  [
    "*",
    ...request.within.map((id) => `in:<#${id}>`),
    ...request.excluding.map((id) => `-in:<#${id}>`),
    ...(request.before === null
      ? []
      : [`before:${isoDay(new Date(request.before.at.getTime() + DAY))}`]),
  ].join(" ");

export const threadTsOf = (permalink: string | undefined) => {
  if (permalink === undefined || !URL.canParse(permalink)) {
    return;
  }
  const thread = new URL(permalink).searchParams.get("thread_ts");
  return thread !== null && isTs(thread) ? thread : undefined;
};

export const searchMatch = (raw: unknown): SearchMatch | null => {
  const hit = Option.getOrNull(decodeSearchHit(raw));
  const conversationId = toId(hit?.channel.id);
  const messageId = toId(hit?.ts);
  if (
    hit === null ||
    conversationId === null ||
    messageId === null ||
    !isTs(messageId)
  ) {
    return null;
  }
  const message = Option.getOrNull(decodeMessage(raw));
  return {
    ...(message === null ? {} : { author: messageAuthor(message) }),
    channelName: hit.channel.name ?? null,
    url: hit.permalink,
    conversationId,
    messageId,
    sentAt: tsToDate(messageId),
    authorId: toId(hit.user),
    content:
      message === null
        ? mrkdwnToRichText(hit.text)
        : messageContent(message).content,
    threadRootId: toId(
      hit.thread_ts !== undefined && isTs(hit.thread_ts)
        ? hit.thread_ts
        : threadTsOf(hit.permalink)
    ),
  };
};
