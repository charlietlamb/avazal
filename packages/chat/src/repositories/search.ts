import type { SealedTables } from "@avazal/crypto/sealed-tables";
import {
  chatConversation,
  chatFile,
  chatMembership,
  chatMessage,
  chatMessageFile,
} from "@avazal/db/schema";
import type { Conversation, Member } from "@avazal/schema/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { FileHit, SearchCounts } from "@avazal/schema/chat-search-api";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { searchMembers } from "./directory";
import { fileTextQuery } from "./file-text";
import { titleGroups } from "./group-titles";
import type { MemberName } from "./member-names";
import { conversationFromRow, fileFromRow } from "./rows";
import { ChatConversations, ChatFiles } from "./sealed-tables";
import type { Db } from "./tx";
import type { Viewer } from "./viewer";

const SIDE_LIMIT = 20;
const FILE_CANDIDATES = 200;
const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toExternalId = Schema.decodeUnknownSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const CHANNEL_KINDS = ["channel", "private"];

const visibleTo = (viewer: Viewer) =>
  and(
    eq(chatMembership.accountId, viewer.accountId),
    isNull(chatMembership.leftAt)
  );

export const searchFiles = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  text: string
): Effect.Effect<readonly FileHit[]> =>
  Effect.gen(function* () {
    const query = fileTextQuery(text);
    if (query === null) {
      return [];
    }
    const match = yield* sealed.match(ChatFiles, viewer.workspace.id, query);
    const rows = yield* Effect.promise(() =>
      db
        .selectDistinctOn([chatFile.externalId], {
          file: chatFile,
          conversationId: chatMessageFile.conversationId,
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
        .where(
          and(
            eq(chatFile.workspaceId, viewer.workspace.id),
            isNull(chatFile.deletedAt),
            visibleTo(viewer),
            match
          )
        )
        .orderBy(asc(chatFile.externalId), desc(chatMessage.sentAt))
        .limit(FILE_CANDIDATES)
    );
    const opened = yield* sealed.open(
      ChatFiles,
      rows.map(({ file, ...shared }) => ({ ...file, shared }))
    );
    return opened
      .filter((row) => ChatFiles.matches(row, query))
      .map(
        ({ shared, ...file }): FileHit => ({
          file: fileFromRow(file),
          conversationId: toConversationId(shared.conversationId),
          sharedBy:
            shared.sharedBy === null ? null : toExternalId(shared.sharedBy),
          sharedAt: shared.sharedAt,
        })
      )
      .toSorted(
        (left, right) =>
          (right.sharedAt?.getTime() ?? 0) - (left.sharedAt?.getTime() ?? 0)
      )
      .slice(0, SIDE_LIMIT);
  });

const containsText = (needle: string, values: readonly (string | null)[]) =>
  values.some((value) => value?.toLowerCase().includes(needle) ?? false);

export const searchChannels = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  text: string
): Effect.Effect<readonly Conversation[]> =>
  Effect.gen(function* () {
    const needle = text.trim().toLowerCase();
    if (needle === "") {
      return [];
    }
    const rows = yield* Effect.promise(() =>
      db
        .select({ conversation: chatConversation })
        .from(chatMembership)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMembership.conversationId)
        )
        .where(
          and(
            visibleTo(viewer),
            eq(chatConversation.workspaceId, viewer.workspace.id),
            inArray(chatConversation.kind, CHANNEL_KINDS)
          )
        )
    );
    const opened = yield* sealed.open(
      ChatConversations,
      rows.map((row) => row.conversation)
    );
    const matched = opened
      .map(conversationFromRow)
      .filter((conversation) =>
        containsText(needle, [
          conversation.name,
          conversation.topic,
          conversation.purpose,
        ])
      )
      .toSorted((left, right) =>
        (left.name ?? "").localeCompare(right.name ?? "")
      )
      .slice(0, SIDE_LIMIT);
    return yield* titleGroups(db, sealed, viewer.memberId, matched);
  });

export const searchPeople = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  names: readonly MemberName[],
  text: string
): Effect.Effect<readonly Member[]> =>
  text === ""
    ? Effect.succeed([])
    : searchMembers(
        db,
        sealed,
        toWorkspaceId(viewer.workspace.id),
        names,
        text,
        SIDE_LIMIT
      );

export const emptyCounts: SearchCounts = {
  messages: 0,
  dms: 0,
  files: 0,
  people: 0,
  channels: 0,
  canvases: 0,
};
