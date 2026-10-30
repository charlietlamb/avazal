import type { ImportPlanConversation } from "@avazal/schema/chat-message-import";
import { Option } from "effect";
import type { ConversationCount } from "./web-api";

export type Counts = Option.Option<ReadonlyMap<string, ConversationCount>>;

const tsValue = (ts: string | null | undefined) => (ts ? Number(ts) : 0);

const countOf = (counts: Counts, conversationId: string) =>
  Option.flatMap(counts, (map) => Option.fromNullable(map.get(conversationId)));

const recency = (counts: Counts, conversation: ImportPlanConversation) =>
  Option.match(countOf(counts, conversation.conversationId), {
    onNone: () => tsValue(conversation.latest),
    onSome: (count) =>
      Math.max(tsValue(count.latest), tsValue(conversation.latest)),
  });

const unread = (counts: Counts, conversation: ImportPlanConversation) =>
  Option.exists(
    countOf(counts, conversation.conversationId),
    (count) => count.unread
  );

export const importOrder = (
  conversations: readonly ImportPlanConversation[],
  counts: Counts
): readonly ImportPlanConversation[] =>
  conversations
    .map((conversation) => ({
      conversation,
      unread: unread(counts, conversation) ? 0 : 1,
      direct: conversation.direct ? 0 : 1,
      recency: recency(counts, conversation),
    }))
    .sort(
      (a, b) =>
        a.unread - b.unread || a.direct - b.direct || b.recency - a.recency
    )
    .map((ranked) => ranked.conversation);

export const hasNewer = (
  counts: Counts,
  conversation: ImportPlanConversation
) =>
  conversation.backfill !== "fresh" &&
  conversation.latest !== null &&
  Option.exists(
    countOf(counts, conversation.conversationId),
    (count) => tsValue(count.latest) > tsValue(conversation.latest)
  );
