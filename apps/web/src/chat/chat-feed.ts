import type { ChatFeedEvent, StoredChatEvent } from "@avazal/schema/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Match, Schema } from "effect";

const ChangedHint = Schema.parseJson(
  Schema.Struct({ workspaceId: Schema.String, seq: Schema.Number })
);
export const parseHint = Schema.decodeUnknownOption(ChangedHint);

type QueryKey = readonly unknown[];

const conversationKeys = (
  base: QueryKey,
  conversationId: string
): readonly QueryKey[] => [
  [...base, "messages", conversationId],
  [...base, "sidebar"],
  [...base, "activity"],
];

const keysFor = (base: QueryKey) =>
  Match.typeTags<ChatFeedEvent, readonly QueryKey[]>()({
    "message.upserted": ({ conversationId }) =>
      conversationKeys(base, conversationId),
    "message.deleted": ({ conversationId }) =>
      conversationKeys(base, conversationId),
    "reactions.changed": ({ conversationId }) => [
      [...base, "messages", conversationId],
      [...base, "activity"],
    ],
    "thread.changed": ({ conversationId, rootId }) => [
      [...base, "replies", conversationId, rootId],
      [...base, "messages", conversationId],
      [...base, "threads"],
      [...base, "activity"],
    ],
    "conversation.changed": ({ conversationId }) => [
      [...base, "messages", conversationId],
      [...base, "sidebar"],
    ],
    "conversation.removed": () => [[...base, "sidebar"]],
    "membership.changed": () => [[...base, "sidebar"]],
    "read.changed": ({ conversationId }) => [
      [...base, "sidebar"],
      [...base, "messages", conversationId],
    ],
    "member.changed": () => [base],
    "org.changed": () => [base],
    "emoji.changed": () => [base],
    "file.changed": () => [base],
    "presence.changed": () => [],
    "sidebar.changed": () => [[...base, "sidebar"]],
    "workspace.changed": () => [["chat", "workspaces"], base],
  });

const keyOf = (key: QueryKey) => JSON.stringify(key);

export const staleKeys = (
  workspaceId: ChatWorkspaceId,
  events: readonly StoredChatEvent[]
): readonly QueryKey[] => {
  const forEvent = keysFor(["chat", workspaceId]);
  return [
    ...new Map(
      events
        .flatMap((stored) => forEvent(stored.event))
        .map((key) => [keyOf(key), key] as const)
    ).values(),
  ];
};
