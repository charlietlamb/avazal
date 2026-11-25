import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatMessage } from "@avazal/db/schema";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { isCommentRoot } from "../../domain/messages/comment-root";
import { messageKey } from "../../domain/messages/message-key";
import { keyed } from "../db/keyed";
import type { Db } from "../db/tx";
import { ChatMessages } from "../sealing/sealed-tables";

const rootKeyOf = (message: ChatMessage) =>
  message.thread === null || message.thread.rootId === message.id
    ? null
    : messageKey(message.conversationId, message.thread.rootId);

export const commentThreads = (
  db: Db,
  sealed: typeof SealedTables.Service,
  messages: readonly ChatMessage[]
): Effect.Effect<ReadonlySet<string>> =>
  Effect.gen(function* () {
    const roots = messages.flatMap((message) =>
      message.thread === null || message.thread.rootId === message.id
        ? []
        : [[message.conversationId, message.thread.rootId]]
    );
    if (roots.length === 0) {
      return new Set<string>();
    }
    const rows = yield* Effect.promise(() =>
      db
        .select()
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.systemKind, "unknown"),
            keyed([chatMessage.conversationId, chatMessage.externalId], roots)
          )
        )
    );
    const opened = yield* sealed.open(ChatMessages, rows);
    return new Set(
      opened
        .filter((row) => isCommentRoot(row.system))
        .map((row) => messageKey(row.conversationId, row.externalId))
    );
  });

export const commentKind = (
  message: ChatMessage,
  threads: ReadonlySet<string>
) => {
  if (isCommentRoot(message.system)) {
    return "root";
  }
  const rootKey = rootKeyOf(message);
  return rootKey !== null && threads.has(rootKey) ? "reply" : null;
};
