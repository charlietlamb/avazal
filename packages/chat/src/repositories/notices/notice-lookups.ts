import { chatMention, chatPresence } from "@avazal/db/schema";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { and, eq, inArray } from "drizzle-orm";
import { dndActiveUntil } from "../../domain/members/dnd-window";
import { messageKey } from "../../domain/messages/message-key";
import type { NoticeFacts } from "../../domain/notices/notice-rules";
import { keyed } from "../db/keyed";
import type { Db } from "../db/tx";
import { BROADCASTS, type Viewer } from "../db/viewer";

export interface MessageRef {
  readonly conversationId: ConversationId;
  readonly messageId: ExternalId;
}

type MentionKind = NonNullable<NoticeFacts["mention"]>;

export const mentionKinds = async (
  db: Db,
  refs: readonly MessageRef[],
  targets: readonly string[],
  general: ReadonlySet<string>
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
    if (
      kinds.get(key) === "direct" ||
      (row.target === "everyone" && !general.has(row.conversationId))
    ) {
      continue;
    }
    if (!BROADCASTS.has(row.target)) {
      kinds.set(key, "direct");
    } else if (row.target !== "here") {
      kinds.set(key, "broadcast");
    } else if (!kinds.has(key)) {
      kinds.set(key, "here");
    }
  }
  return kinds;
};

export const dndUntilOf = async (db: Db, viewer: Viewer, now: Date) => {
  const [row] = await db
    .select({
      dndUntil: chatPresence.dndUntil,
      dndScheduleStart: chatPresence.dndScheduleStart,
      dndScheduleEnd: chatPresence.dndScheduleEnd,
    })
    .from(chatPresence)
    .where(
      and(
        eq(chatPresence.workspaceId, viewer.workspace.id),
        eq(chatPresence.memberExternalId, viewer.memberId)
      )
    )
    .limit(1);
  return row === undefined ? null : dndActiveUntil(row, now);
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
