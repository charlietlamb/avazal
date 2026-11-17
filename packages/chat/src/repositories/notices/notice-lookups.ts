import { chatMention, chatPresence, chatThreadState } from "@avazal/db/schema";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { and, eq, inArray } from "drizzle-orm";
import { messageKey } from "../../domain/messages/message-key";
import { keyed } from "../db/keyed";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";

export interface MessageRef {
  readonly conversationId: ConversationId;
  readonly messageId: ExternalId;
}

const BROADCASTS: ReadonlySet<string> = new Set([
  "here",
  "channel",
  "everyone",
]);

export type MentionKind = "direct" | "broadcast";

export const mentionKinds = async (
  db: Db,
  refs: readonly MessageRef[],
  targets: readonly string[]
) => {
  const rows = await db
    .select({
      conversationId: chatMention.conversationId,
      messageId: chatMention.messageId,
      target: chatMention.target,
    })
    .from(chatMention)
    .where(
      and(
        inArray(chatMention.target, [...targets]),
        keyed(
          [chatMention.conversationId, chatMention.messageId],
          refs.map((ref) => [ref.conversationId, ref.messageId])
        )
      )
    );
  const kinds = new Map<string, MentionKind>();
  for (const row of rows) {
    const key = messageKey(row.conversationId, row.messageId);
    if (kinds.get(key) !== "direct") {
      kinds.set(key, BROADCASTS.has(row.target) ? "broadcast" : "direct");
    }
  }
  return kinds;
};

export const followedRoots = async (
  db: Db,
  viewer: Viewer,
  messages: readonly ChatMessage[]
) => {
  const roots = messages.flatMap((message) =>
    message.thread === null || message.thread.rootId === message.id
      ? []
      : [
          {
            conversationId: message.conversationId,
            rootId: message.thread.rootId,
          },
        ]
  );
  if (roots.length === 0) {
    return new Set<string>();
  }
  const rows = await db
    .select({
      conversationId: chatThreadState.conversationId,
      rootId: chatThreadState.rootMessageId,
    })
    .from(chatThreadState)
    .where(
      and(
        eq(chatThreadState.accountId, viewer.accountId),
        eq(chatThreadState.following, true),
        keyed(
          [chatThreadState.conversationId, chatThreadState.rootMessageId],
          roots.map((root) => [root.conversationId, root.rootId])
        )
      )
    );
  return new Set(rows.map((row) => messageKey(row.conversationId, row.rootId)));
};

export const dndUntilOf = async (db: Db, viewer: Viewer) => {
  const [row] = await db
    .select({ dndUntil: chatPresence.dndUntil })
    .from(chatPresence)
    .where(
      and(
        eq(chatPresence.workspaceId, viewer.workspace.id),
        eq(chatPresence.memberExternalId, viewer.memberId)
      )
    )
    .limit(1);
  return row?.dndUntil ?? null;
};

const SOMEONE = "Someone";

export const authorIdOf = (message: ChatMessage) =>
  message.author._tag === "Member" || message.author._tag === "App"
    ? message.author.memberId
    : null;

export const speakerName = (
  message: ChatMessage,
  names: ReadonlyMap<string, string>
) => {
  switch (message.author._tag) {
    case "App":
      return message.author.name;
    case "Member":
      return names.get(message.author.memberId) ?? SOMEONE;
    default:
      return SOMEONE;
  }
};
