import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatFile,
  chatMembership,
  chatMessage,
  chatMessageFile,
} from "@avazal/db/schema";
import type { Member } from "@avazal/schema/chat";
import {
  ChatWorkspaceId,
  type ConversationId,
  ConversationId as ConversationIdSchema,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { SystemEvent } from "@avazal/schema/chat-message";
import type {
  FileEntry,
  FileFilter,
  FileSort,
  FilesPage,
  HuddleEntry,
  HuddlesPage,
  MessageList,
} from "@avazal/schema/chat-surfaces";
import type { ProviderLink } from "@avazal/schema/provider-link";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { fileKind } from "../domain/file-kind";
import { messageKey } from "../domain/message-key";
import { fileTextQuery } from "./file-text";
import { hydrateMessages, loadMembers, membersOf } from "./hydrate";
import { fileFromRow, type MessageRow, type OpenedMessage } from "./rows";
import { ChatFiles, ChatMessages } from "./sealed-tables";
import type { Db } from "./tx";
import type { Viewer } from "./viewer";

const FILES_CAP = 200;
const HUDDLES_CAP = 50;
const SENT_CAP = 100;
const LIVE_WINDOW_MS = 24 * 60 * 60 * 1000;

const toConversationId = Schema.decodeUnknownSync(ConversationIdSchema);
const toExternalId = Schema.decodeUnknownSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const workspaceOf = (viewer: Viewer) => toWorkspaceId(viewer.workspace.id);

export interface FileQuery {
  readonly conversationId?: ConversationId;
  readonly kind: FileFilter;
  readonly query?: string;
  readonly sort: FileSort;
}

export type HuddleLink = (
  conversationExternalId: string
) => ProviderLink | null;

export interface ChatSurfaceReadsShape {
  readonly files: (
    viewer: Viewer,
    query: FileQuery
  ) => Effect.Effect<FilesPage>;
  readonly fileTitles: (
    workspaceId: ChatWorkspaceId,
    fileIds: readonly ExternalId[]
  ) => Effect.Effect<ReadonlyMap<ExternalId, string>>;
  readonly huddles: (
    viewer: Viewer,
    join: HuddleLink
  ) => Effect.Effect<HuddlesPage>;
  readonly members: (
    viewer: Viewer,
    memberIds: readonly string[]
  ) => Effect.Effect<readonly Member[]>;
  readonly pinned: (
    viewer: Viewer,
    conversationId: ConversationId
  ) => Effect.Effect<MessageList>;
  readonly sent: (viewer: Viewer) => Effect.Effect<MessageList>;
}

export class ChatSurfaceReads extends Context.Tag(
  "@avazal/chat/ChatSurfaceReads"
)<ChatSurfaceReads, ChatSurfaceReadsShape>() {}

const memberOf = (viewer: Viewer) =>
  and(
    eq(chatMembership.accountId, viewer.accountId),
    isNull(chatMembership.leftAt)
  );

const byName = (left: FileEntry, right: FileEntry) =>
  left.file.name.localeCompare(right.file.name, undefined, {
    sensitivity: "base",
  });

const SORTS: Readonly<
  Record<FileSort, (left: FileEntry, right: FileEntry) => number>
> = {
  recent: (left, right) => right.sharedAt.getTime() - left.sharedAt.getTime(),
  name: byName,
  size: (left, right) =>
    (right.file.size ?? 0) - (left.file.size ?? 0) || byName(left, right),
};

type Huddle = Extract<SystemEvent, { readonly _tag: "huddle" }>;

const notesOf = (fileId: string | undefined) =>
  fileId === undefined ? null : toExternalId(fileId);

const huddleOf = (row: OpenedMessage): Huddle | null =>
  row.system?._tag === "huddle" ? row.system : null;

interface HuddleRow extends OpenedMessage {
  readonly conversationExternalId: string;
}

const partitionHuddles = (
  rows: readonly HuddleRow[],
  notes: ReadonlyMap<string, string>,
  now: number,
  join: HuddleLink
) => {
  const live: HuddleEntry[] = [];
  const recent: HuddleEntry[] = [];
  for (const message of rows) {
    const huddle = huddleOf(message);
    if (huddle === null) {
      continue;
    }
    const isLive =
      huddle.endedAt === null &&
      now - huddle.startedAt.getTime() < LIVE_WINDOW_MS;
    const entry: HuddleEntry = {
      conversationId: toConversationId(message.conversationId),
      messageId: toExternalId(message.externalId),
      startedAt: huddle.startedAt,
      endedAt: huddle.endedAt,
      memberIds: huddle.memberIds,
      notesFileId: notesOf(
        notes.get(messageKey(message.conversationId, message.externalId))
      ),
      replyCount: message.replyCount,
      join: isLive ? join(message.conversationExternalId) : null,
    };
    if (isLive) {
      live.push(entry);
    } else if (huddle.endedAt !== null) {
      recent.push(entry);
    }
  }
  return { live, recent };
};

const loadNotes = async (
  db: Db,
  rows: readonly { conversationId: string; externalId: string }[]
) => {
  if (rows.length === 0) {
    return new Map<string, string>();
  }
  const found = await db
    .select({
      conversationId: chatMessageFile.conversationId,
      messageId: chatMessageFile.messageId,
      fileId: chatFile.externalId,
    })
    .from(chatMessageFile)
    .innerJoin(
      chatFile,
      and(
        eq(chatFile.workspaceId, chatMessageFile.workspaceId),
        eq(chatFile.externalId, chatMessageFile.fileExternalId)
      )
    )
    .where(
      and(
        eq(chatFile.mode, "huddle_notes"),
        isNull(chatFile.deletedAt),
        sql`(${chatMessageFile.conversationId}, ${chatMessageFile.messageId}) in (${sql.join(
          rows.map((row) => sql`(${row.conversationId}, ${row.externalId})`),
          sql`, `
        )})`
      )
    );
  return new Map(
    found.map((row) => [
      messageKey(row.conversationId, row.messageId),
      row.fileId,
    ])
  );
};

export const ChatSurfaceReadsLive = Layer.effect(
  ChatSurfaceReads,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const messageList = (viewer: Viewer, rows: readonly MessageRow[]) =>
      Effect.gen(function* () {
        const messages = yield* hydrateMessages(
          db,
          sealed,
          viewer.accountId,
          rows
        );
        return {
          messages,
          members: yield* membersOf(db, sealed, workspaceOf(viewer), messages),
        };
      });

    const files: ChatSurfaceReadsShape["files"] = (viewer, query) =>
      Effect.gen(function* () {
        const text = fileTextQuery(query.query ?? "");
        const match =
          text === null
            ? undefined
            : yield* sealed.match(ChatFiles, viewer.workspace.id, text);
        const rows = yield* Effect.promise(() =>
          db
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
            .where(
              and(
                eq(chatFile.workspaceId, workspaceOf(viewer)),
                isNull(chatFile.deletedAt),
                isNull(chatMessage.deletedAt),
                memberOf(viewer),
                query.conversationId === undefined
                  ? undefined
                  : eq(chatMessageFile.conversationId, query.conversationId),
                match
              )
            )
            .orderBy(asc(chatFile.externalId), desc(chatMessage.sentAt))
        );
        const opened = yield* sealed.open(
          ChatFiles,
          rows.map(({ file, ...shared }) => ({ ...file, shared }))
        );
        const entries = opened
          .filter((row) => text === null || ChatFiles.matches(row, text))
          .map(({ shared, ...row }): FileEntry => {
            const file = fileFromRow(row);
            return {
              file,
              kind: fileKind(file),
              conversationId: toConversationId(shared.conversationId),
              messageId: toExternalId(shared.messageId),
              sharedBy:
                shared.sharedBy === null ? null : toExternalId(shared.sharedBy),
              sharedAt: shared.sharedAt,
            };
          })
          .filter((entry) => query.kind === "all" || entry.kind === query.kind)
          .toSorted(SORTS[query.sort])
          .slice(0, FILES_CAP);
        return {
          files: entries,
          members: yield* loadMembers(
            db,
            sealed,
            workspaceOf(viewer),
            entries.flatMap((entry) => entry.sharedBy ?? [])
          ),
        };
      }).pipe(Effect.withSpan("ChatSurfaceReads.files"));

    const huddles: ChatSurfaceReadsShape["huddles"] = (viewer, join) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.gen(function* () {
          const rows = yield* Effect.promise(() =>
            db
              .select({
                message: chatMessage,
                externalId: chatConversation.externalId,
              })
              .from(chatMessage)
              .innerJoin(
                chatMembership,
                eq(chatMembership.conversationId, chatMessage.conversationId)
              )
              .innerJoin(
                chatConversation,
                eq(chatConversation.id, chatMessage.conversationId)
              )
              .where(
                and(
                  eq(chatMessage.workspaceId, workspaceOf(viewer)),
                  memberOf(viewer),
                  isNull(chatMessage.deletedAt),
                  eq(chatMessage.systemKind, "huddle")
                )
              )
              .orderBy(desc(chatMessage.sentAt), desc(chatMessage.externalId))
              .limit(HUDDLES_CAP)
          );
          const opened = yield* sealed.open(
            ChatMessages,
            rows.map((row) => ({
              ...row.message,
              conversationExternalId: row.externalId,
            }))
          );
          const notes = yield* Effect.promise(() => loadNotes(db, opened));
          const { live, recent } = partitionHuddles(opened, notes, now, join);
          return {
            live,
            recent,
            members: yield* loadMembers(
              db,
              sealed,
              workspaceOf(viewer),
              [...live, ...recent].flatMap((entry) => entry.memberIds)
            ),
          };
        }).pipe(Effect.withSpan("ChatSurfaceReads.huddles"))
      );

    const sent: ChatSurfaceReadsShape["sent"] = (viewer) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({ message: chatMessage })
            .from(chatMessage)
            .innerJoin(
              chatMembership,
              eq(chatMembership.conversationId, chatMessage.conversationId)
            )
            .where(
              and(
                eq(chatMessage.workspaceId, workspaceOf(viewer)),
                eq(chatMessage.authorExternalId, viewer.memberId),
                memberOf(viewer),
                isNull(chatMessage.deletedAt),
                inArray(chatMessage.kind, ["message", "me"])
              )
            )
            .orderBy(desc(chatMessage.sentAt), desc(chatMessage.externalId))
            .limit(SENT_CAP)
        );
        return yield* messageList(
          viewer,
          rows.map((row) => row.message)
        );
      }).pipe(Effect.withSpan("ChatSurfaceReads.sent"));

    const pinned: ChatSurfaceReadsShape["pinned"] = (viewer, conversationId) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(chatMessage)
            .where(
              and(
                eq(chatMessage.conversationId, conversationId),
                eq(chatMessage.isPinned, true),
                isNull(chatMessage.deletedAt)
              )
            )
            .orderBy(desc(chatMessage.sentAt), desc(chatMessage.externalId))
        );
        return yield* messageList(viewer, rows);
      }).pipe(Effect.withSpan("ChatSurfaceReads.pinned"));

    const members: ChatSurfaceReadsShape["members"] = (viewer, memberIds) =>
      loadMembers(db, sealed, workspaceOf(viewer), memberIds).pipe(
        Effect.withSpan("ChatSurfaceReads.members")
      );

    const fileTitles: ChatSurfaceReadsShape["fileTitles"] = (
      workspaceId,
      fileIds
    ) =>
      Effect.gen(function* () {
        if (fileIds.length === 0) {
          return new Map<ExternalId, string>();
        }
        const rows = yield* Effect.promise(() =>
          db
            .select({
              workspaceId: chatFile.workspaceId,
              externalId: chatFile.externalId,
              name: chatFile.name,
              title: chatFile.title,
            })
            .from(chatFile)
            .where(
              and(
                eq(chatFile.workspaceId, workspaceId),
                inArray(chatFile.externalId, [...fileIds]),
                isNull(chatFile.deletedAt)
              )
            )
        );
        const opened = yield* sealed.open(ChatFiles, rows);
        return new Map(
          opened.flatMap((row) => {
            const title = row.title?.trim() || row.name.trim();
            return title === "" || title === row.externalId
              ? []
              : [[toExternalId(row.externalId), title] as const];
          })
        );
      }).pipe(Effect.withSpan("ChatSurfaceReads.fileTitles"));

    return ChatSurfaceReads.of({
      fileTitles,
      files,
      huddles,
      members,
      pinned,
      sent,
    });
  })
);
