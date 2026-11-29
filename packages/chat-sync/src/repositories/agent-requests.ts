import {
  ChatConversations,
  ChatMessages,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMessage,
  user,
} from "@avazal/db/schema";
import { mentionTargets } from "@avazal/schema/chat/messages/rich-text";
import { and, desc, eq, lte, ne, or } from "drizzle-orm";
import { Array as Arr, Effect, Option } from "effect";
import type { HeardMessage } from "../services/surfaces/app-replies";

const THREAD_LOOKBACK = 30;

export const agentRequests = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;

  const mentionOf = (reply: HeardMessage, rootId: string, botId: string) =>
    Effect.promise(() =>
      db
        .select()
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.conversationId, reply.conversationId),
            or(
              eq(chatMessage.externalId, rootId),
              eq(chatMessage.threadRootId, rootId)
            ),
            lte(chatMessage.sentAt, reply.message.sentAt),
            ne(chatMessage.externalId, reply.message.id)
          )
        )
        .orderBy(desc(chatMessage.sentAt))
        .limit(THREAD_LOOKBACK)
    ).pipe(
      Effect.flatMap((rows) => sealed.open(ChatMessages, rows)),
      Effect.map((rows) =>
        Arr.findFirst(
          rows,
          (row) =>
            row.authorExternalId !== null &&
            row.deletedAt === null &&
            mentionTargets(row.content).includes(botId)
        )
      )
    );

  const requesterOf = (reply: HeardMessage, memberId: string) =>
    Effect.promise(() =>
      db
        .select({ userId: chatAccount.userId, name: user.name })
        .from(chatAccount)
        .innerJoin(user, eq(user.id, chatAccount.userId))
        .where(
          and(
            eq(chatAccount.workspaceId, reply.workspaceId),
            eq(chatAccount.memberExternalId, memberId),
            ne(chatAccount.status, "revoked")
          )
        )
        .limit(1)
    ).pipe(Effect.map(Arr.head));

  const placeOf = (reply: HeardMessage) =>
    Effect.promise(() =>
      db
        .select()
        .from(chatConversation)
        .where(eq(chatConversation.id, reply.conversationId))
        .limit(1)
    ).pipe(
      Effect.flatMap((rows) => sealed.open(ChatConversations, rows)),
      Effect.map((rows) =>
        Option.match(Arr.head(rows), {
          onNone: () => "Slack",
          onSome: (row) =>
            (row.kind === "channel" || row.kind === "private") &&
            row.name !== null
              ? `# ${row.name}`
              : "Slack",
        })
      )
    );

  return { mentionOf, placeOf, requesterOf };
});
