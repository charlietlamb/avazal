import type { ImportPlanConversation } from "@avazal/schema/chat/messages/import";
import { compareTs } from "@avazal/slack/mapping/ts";
import { Option } from "effect";
import { tsOrEpoch } from "../message-ts";
import type { ConversationCount } from "../transport/web-api";

export type Counts = Option.Option<ReadonlyMap<string, ConversationCount>>;

const countOf = (counts: Counts, conversationId: string) =>
  Option.flatMap(counts, (map) => Option.fromNullable(map.get(conversationId)));

const newer = (left: string, right: string) =>
  compareTs(left, right) >= 0 ? left : right;

const recency = (counts: Counts, conversation: ImportPlanConversation) =>
  Option.match(countOf(counts, conversation.conversationId), {
    onNone: () => tsOrEpoch(conversation.latest),
    onSome: (count) =>
      newer(tsOrEpoch(count.latest), tsOrEpoch(conversation.latest)),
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
        a.unread - b.unread ||
        a.direct - b.direct ||
        compareTs(b.recency, a.recency)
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
    (count) =>
      compareTs(tsOrEpoch(count.latest), tsOrEpoch(conversation.latest)) > 0
  );
