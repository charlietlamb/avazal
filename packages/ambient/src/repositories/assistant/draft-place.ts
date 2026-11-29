import type { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMessage,
  member as memberTable,
} from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toAccountId,
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { MemberId } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Array as Arr, Effect, Option } from "effect";

export interface DraftPlace {
  readonly accountId: ChatAccountId;
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId;
  readonly userId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export const draftPlaceOf =
  (db: typeof Database.Service) =>
  (organizationId: string, ref: MessageRef, owner: MemberId) =>
    Effect.promise(() =>
      db
        .select({
          accountId: chatAccount.id,
          userId: chatAccount.userId,
          workspaceId: chatConversation.workspaceId,
          threadRootId: chatMessage.threadRootId,
        })
        .from(chatMessage)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessage.conversationId)
        )
        .innerJoin(
          memberTable,
          and(
            eq(memberTable.organizationId, chatMessage.organizationId),
            eq(memberTable.id, owner)
          )
        )
        .innerJoin(
          chatAccount,
          and(
            eq(chatAccount.userId, memberTable.userId),
            eq(chatAccount.organizationId, chatMessage.organizationId),
            eq(chatAccount.workspaceId, chatConversation.workspaceId)
          )
        )
        .where(
          and(
            eq(chatMessage.organizationId, organizationId),
            eq(chatMessage.conversationId, ref.conversationId),
            eq(chatMessage.externalId, ref.id)
          )
        )
        .limit(1)
    ).pipe(
      Effect.map((rows) =>
        Option.map(
          Arr.head(rows),
          (row): DraftPlace => ({
            accountId: toAccountId(row.accountId),
            conversationId: toConversationId(ref.conversationId),
            threadRootId: toExternalId(row.threadRootId ?? ref.id),
            userId: row.userId,
            workspaceId: toWorkspaceId(row.workspaceId),
          })
        )
      )
    );
