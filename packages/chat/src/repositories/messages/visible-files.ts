import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatConversation,
  chatFile,
  chatMembership,
  chatMessage,
  chatMessageFile,
} from "@avazal/db/schema";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { Effect } from "effect";
import { fileFromRow } from "../db/rows";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { heldBy } from "../members/membership";
import { ChatFiles } from "../sealing/sealed-tables";
import { fileTextQuery } from "./file-text";

export interface VisibleFileFilter {
  readonly activeConversationsOnly?: boolean;
  readonly conversationId?: string;
  readonly limit?: number;
  readonly text: string;
}

export const visibleFiles = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  filter: VisibleFileFilter
) =>
  Effect.gen(function* () {
    const text = fileTextQuery(filter.text);
    const match =
      text === null
        ? undefined
        : yield* sealed.match(ChatFiles, viewer.workspace.id, text);
    const rows = yield* Effect.promise(() => {
      const query = db
        .selectDistinctOn([chatFile.externalId], {
          file: chatFile,
          conversationId: chatMessageFile.conversationId,
          messageId: chatMessageFile.messageId,
          sharedBy: chatMessage.authorExternalId,
          sharedAt: chatMessage.sentAt,
        })
        .from(chatFile)
        .innerJoin(
          chatMessageFile,
          and(
            eq(chatMessageFile.workspaceId, chatFile.workspaceId),
            eq(chatMessageFile.fileExternalId, chatFile.externalId)
          )
        )
        .innerJoin(
          chatMessage,
          and(
            eq(chatMessage.conversationId, chatMessageFile.conversationId),
            eq(chatMessage.externalId, chatMessageFile.messageId)
          )
        )
        .innerJoin(
          chatMembership,
          eq(chatMembership.conversationId, chatMessageFile.conversationId)
        )
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessageFile.conversationId)
        )
        .where(
          and(
            eq(chatFile.workspaceId, viewer.workspace.id),
            isNull(chatFile.deletedAt),
            isNull(chatMessage.deletedAt),
            heldBy(viewer.accountId),
            filter.activeConversationsOnly
              ? eq(chatConversation.isArchived, false)
              : undefined,
            filter.conversationId === undefined
              ? undefined
              : eq(chatMessageFile.conversationId, filter.conversationId),
            match
          )
        )
        .orderBy(asc(chatFile.externalId), desc(chatMessage.sentAt))
        .$dynamic();
      return filter.limit === undefined ? query : query.limit(filter.limit);
    });
    const opened = yield* sealed.open(
      ChatFiles,
      rows.map(({ file, ...shared }) => ({ ...file, shared }))
    );
    return opened
      .filter((row) => text === null || ChatFiles.matches(row, text))
      .map(({ shared, ...row }) => ({
        file: fileFromRow(row),
        conversationId: toConversationId(shared.conversationId),
        messageId: toExternalId(shared.messageId),
        sharedBy:
          shared.sharedBy === null ? null : toExternalId(shared.sharedBy),
        sharedAt: shared.sharedAt,
      }));
  });
