import type {
  ProviderSearchQuery,
  SearchHasFilter,
  SearchMatch,
} from "@avazal/chat/chat-provider";
import { toId } from "./ids";
import { mrkdwnToRichText } from "./mrkdwn";
import { isTs, tsToDate } from "./ts";

const HAS_MODIFIERS: Readonly<Record<SearchHasFilter, string>> = {
  link: "has:link",
  file: "has:file",
  reaction: "has:reaction",
  pin: "has:pin",
};

const DAY = 86_400_000;

const isoDay = (at: Date) => at.toISOString().slice(0, 10);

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

interface SlackMatch {
  readonly channel: { readonly id: string };
  readonly permalink?: string | undefined;
  readonly text: string;
  readonly ts: string;
  readonly user?: string | undefined;
}

const threadOf = (permalink: string | undefined) => {
  if (permalink === undefined) {
    return null;
  }
  const thread = URL.canParse(permalink)
    ? new URL(permalink).searchParams.get("thread_ts")
    : null;
  return thread !== null && isTs(thread) ? toId(thread) : null;
};

export const searchMatch = (match: SlackMatch): SearchMatch | null => {
  const conversationId = toId(match.channel.id);
  const messageId = toId(match.ts);
  if (conversationId === null || messageId === null || !isTs(messageId)) {
    return null;
  }
  return {
    conversationId,
    messageId,
    sentAt: tsToDate(messageId),
    authorId: toId(match.user),
    content: mrkdwnToRichText(match.text),
    threadRootId: threadOf(match.permalink),
  };
};
