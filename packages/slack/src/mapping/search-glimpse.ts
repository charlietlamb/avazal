import type { ChatChange } from "@avazal/chat/changes";
import type {
  MessageCursor,
  RecentMatch,
  RecentRequest,
} from "@avazal/chat/chat-provider";
import { Option, Schema } from "effect";
import { SlackMessage } from "../schemas/message";
import { messageChanges } from "./from-history";
import { toId } from "./ids";
import { compareTs, isTs, tsToDate } from "./ts";

const DAY = 86_400_000;

const isoDay = (at: Date) => at.toISOString().slice(0, 10);

export const recentQuery = (request: RecentRequest): string =>
  [
    "*",
    ...request.within.map((id) => `in:<#${id}>`),
    ...request.excluding.map((id) => `-in:<#${id}>`),
    ...(request.before === null
      ? []
      : [`before:${isoDay(new Date(request.before.at.getTime() + DAY))}`]),
  ].join(" ");

const SearchHit = Schema.Struct({
  channel: Schema.Struct({ id: Schema.String }),
  permalink: Schema.optional(Schema.String),
  ts: Schema.String,
});
const decodeHit = Schema.decodeUnknownOption(SearchHit);
const decodeMessage = Schema.decodeUnknownOption(SlackMessage);

const threadOf = (permalink: string | undefined) => {
  if (permalink === undefined || !URL.canParse(permalink)) {
    return;
  }
  const thread = new URL(permalink).searchParams.get("thread_ts");
  return thread !== null && isTs(thread) ? thread : undefined;
};

const messageOf = (raw: object, threadTs: string | undefined) => {
  const withThread =
    threadTs === undefined ? raw : { ...raw, thread_ts: threadTs };
  return decodeMessage(withThread).pipe(
    Option.orElse(() =>
      decodeMessage({ ...withThread, files: [], attachments: [] })
    )
  );
};

const glimpsed = (change: ChatChange): readonly ChatChange[] => {
  switch (change._tag) {
    case "MessageUpserted":
      return [
        {
          _tag: "MessageGlimpsed",
          conversationId: change.conversationId,
          message: change.message,
        },
      ];
    case "ReactionsReplaced":
      return [];
    default:
      return [change];
  }
};

export interface Glimpse {
  readonly changes: readonly ChatChange[];
  readonly match: RecentMatch;
}

export const searchGlimpse = (raw: unknown): Glimpse | null => {
  const hit = Option.getOrNull(decodeHit(raw));
  const conversationId = toId(hit?.channel.id);
  const messageId = toId(hit?.ts);
  if (
    hit === null ||
    typeof raw !== "object" ||
    raw === null ||
    conversationId === null ||
    messageId === null ||
    !isTs(messageId)
  ) {
    return null;
  }
  const message = Option.getOrNull(messageOf(raw, threadOf(hit.permalink)));
  if (message === null) {
    return null;
  }
  return {
    match: { conversationId, messageId, sentAt: tsToDate(messageId) },
    changes: messageChanges(conversationId, message).flatMap(glimpsed),
  };
};

export const olderThan =
  (before: MessageCursor | null) =>
  (glimpse: Glimpse): boolean =>
    before === null || compareTs(glimpse.match.messageId, before.messageId) < 0;
