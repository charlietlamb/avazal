import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatConversation,
  chatFile,
  chatMembership,
  chatMessage,
  chatMessageFile,
} from "@avazal/db/schema";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { and, asc, desc, eq, inArray, isNull, type SQL } from "drizzle-orm";
import type { PgSelect } from "drizzle-orm/pg-core";
import { Effect } from "effect";
import { fileColumns, fileFromRow } from "../db/rows";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { heldBy } from "../members/membership";
import { ChatFiles } from "../sealing/sealed-tables";
import { fileTextQuery } from "./file-text";

export interface VisibleFileFilter {
  readonly activeConversationsOnly?: boolean;
  readonly conversationId?: string;
  readonly fileIds?: readonly string[];
  readonly limit?: number;
  readonly modes?: readonly string[];
  readonly text: string;
}

const rankColumns = {
  externalId: chatFile.externalId,
  mode: chatFile.mode,
  fileType: chatFile.fileType,
  mimeType: chatFile.mimeType,
  sharedAt: chatMessage.sentAt,
};

const visibleColumns = {
  file: fileColumns,
  conversationId: chatMessageFile.conversationId,
  messageId: chatMessageFile.messageId,
  sharedBy: chatMessage.authorExternalId,
  sharedAt: chatMessage.sentAt,
};

const visibleQuery = <T extends PgSelect>(
  select: T,
  viewer: Viewer,
  filter: VisibleFileFilter,
  match: SQL | undefined
) => {
  const query = select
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
        filter.modes === undefined
          ? undefined
          : inArray(chatFile.mode, [...filter.modes]),
        filter.fileIds === undefined
          ? undefined
          : inArray(chatFile.externalId, [...filter.fileIds]),
        match
      )
    )
    .orderBy(asc(chatFile.externalId), desc(chatMessage.sentAt));
  return filter.limit === undefined ? query : query.limit(filter.limit);
};

export const visibleFileRanks = (
  db: Db,
  viewer: Viewer,
  filter: Omit<VisibleFileFilter, "text">
) =>
  Effect.promise(() =>
    visibleQuery(
      db
        .selectDistinctOn([chatFile.externalId], rankColumns)
        .from(chatFile)
        .$dynamic(),
      viewer,
      { ...filter, text: "" },
      undefined
    )
  ).pipe(Effect.withSpan("visibleFileRanks"));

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
    const rows = yield* Effect.promise(() =>
      visibleQuery(
        db
          .selectDistinctOn([chatFile.externalId], visibleColumns)
          .from(chatFile)
          .$dynamic(),
        viewer,
        filter,
        match
      )
    );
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
