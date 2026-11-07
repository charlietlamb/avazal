import type { ChatChange } from "@avazal/chat/domain/changes";
import type {
  MessageCursor,
  RecentMatch,
} from "@avazal/chat/ports/chat-provider-types";
import { Option, Schema } from "effect";
import { SlackMessage } from "../schemas/messages/message";
import { messageChanges } from "./history/from-history";
import { toId } from "./ids";
import { decodeSearchHit, threadTsOf } from "./search";
import { compareTs, isTs, tsToDate } from "./ts";

const decodeMessage = Schema.decodeUnknownOption(SlackMessage);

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
  const hit = Option.getOrNull(decodeSearchHit(raw));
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
  const message = Option.getOrNull(messageOf(raw, threadTsOf(hit.permalink)));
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
