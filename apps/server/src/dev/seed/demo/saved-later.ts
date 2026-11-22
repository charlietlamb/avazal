import { Database } from "@avazal/db/client";
import { chatAccount, chatLater, chatMessage } from "@avazal/db/schema";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { Effect } from "effect";
import {
  chatConversation,
} from "@avazal/db/schema";
import { type DemoContext, minutesAgo, minutesFromNow } from "./context";

const SAVED = [
  { channel: "C0DESIGN", savedMinutesAgo: 55, remindInMinutes: 180 },
  { channel: "C0ENG", savedMinutesAgo: 25, remindInMinutes: null },
] as const;

export const seedSavedLater = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const { organizationId, userId } = context.owner;
    yield* Effect.promise(async () => {
      const [account] = await db
        .select({ id: chatAccount.id })
        .from(chatAccount)
        .where(
          and(
            eq(chatAccount.workspaceId, context.chatWorkspaceId),
            eq(chatAccount.userId, userId)
          )
        );
      const conversations = await db
        .select({
          id: chatConversation.id,
          externalId: chatConversation.externalId,
        })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.workspaceId, context.chatWorkspaceId),
            inArray(
              chatConversation.externalId,
              SAVED.map(({ channel }) => channel)
            )
          )
        );
      if (account === undefined) {
        throw new Error("demo seed needs the canonical chat account");
      }
      for (const saved of SAVED) {
        const conversation = conversations.find(
          ({ externalId }) => externalId === saved.channel
        );
        if (conversation === undefined) {
          continue;
        }
        const [message] = await db
          .select({ externalId: chatMessage.externalId })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.conversationId, conversation.id),
              isNull(chatMessage.threadRootId),
              isNull(chatMessage.deletedAt)
            )
          )
          .orderBy(desc(chatMessage.sentAt))
          .limit(1);
        if (message === undefined) {
          continue;
        }
        const savedAt = minutesAgo(context, saved.savedMinutesAgo);
        await db.insert(chatLater).values({
          accountId: account.id,
          conversationId: conversation.id,
          messageId: message.externalId,
          organizationId,
          state: "in_progress",
          source: "avazal",
          remindAt:
            saved.remindInMinutes === null
              ? null
              : minutesFromNow(context, saved.remindInMinutes),
          savedAt,
          updatedAt: savedAt,
        });
      }
    });
  }).pipe(Effect.withSpan("DemoSeed.savedLater"));
