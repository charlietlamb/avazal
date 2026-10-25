import { chatScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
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
  ProviderLink,
} from "@avazal/schema/chat-surfaces";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { fileKind } from "../domain/file-kind";
import { fileMatch, fileTextQuery, matchesFile } from "./file-text";
import { hydrateMessages, loadMembers, membersOf } from "./hydrate";
import { fileFromRow, type MessageRow, messageFieldsFromRow } from "./rows";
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

const huddleOf = (keys: ScopeKeys, row: MessageRow): Huddle | null => {
  const system = messageFieldsFromRow(keys, row).system;
  return system?._tag === "huddle" ? system : null;
};

interface HuddleRow {
  readonly externalId: string;
  readonly message: MessageRow;
}

const partitionHuddles = (
  keys: ScopeKeys,
  rows: readonly HuddleRow[],
  notes: ReadonlyMap<string, string>,
  now: number,
  join: HuddleLink
) => {
  const live: HuddleEntry[] = [];
  const recent: HuddleEntry[] = [];
  for (const { message, externalId } of rows) {
    const huddle = huddleOf(keys, message);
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
        notes.get(`${message.conversationId}:${message.externalId}`)
      ),
      replyCount: message.replyCount,
      join: isLive ? join(externalId) : null,
    };
    if (isLive) {
      live.push(entry);
    } else if (huddle.endedAt !== null) {
      recent.push(entry);
    }
  }
  return { live, recent };
};

const loadNotes = async (db: Db, rows: readonly MessageRow[]) => {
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
    found.map((row) => [`${row.conversationId}:${row.messageId}`, row.fileId])
  );
};

export const ChatSurfaceReadsLive = Layer.effect(
  ChatSurfaceReads,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* scopedKeyring(chatScope);

    const traced =
      (name: string) =>
      <A>(viewer: Viewer, run: (keys: ScopeKeys) => Promise<A>) =>
        keyring.one(viewer.workspace.id).pipe(
          Effect.flatMap((keys) => Effect.promise(() => run(keys))),
          Effect.withSpan(`ChatSurfaceReads.${name}`)
        );

    const messageList = async (
      keys: ScopeKeys,
      viewer: Viewer,
      rows: readonly MessageRow[]
    ) => {
      const messages = await hydrateMessages(db, keys, viewer.accountId, rows);
      return {
        messages,
        members: await membersOf(db, keys, workspaceOf(viewer), messages),
      };
    };

    const files: ChatSurfaceReadsShape["files"] = (viewer, query) =>
      traced("files")(viewer, async (keys) => {
        const text = fileTextQuery(query.query ?? "");
        const rows = await db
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
              text === null ? undefined : fileMatch(keys, text)
            )
          )
          .orderBy(asc(chatFile.externalId), desc(chatMessage.sentAt));
        const entries = rows
          .filter((row) => text === null || matchesFile(keys, row.file, text))
          .map((row): FileEntry => {
            const file = fileFromRow(keys, row.file);
            return {
              file,
              kind: fileKind(file),
              conversationId: toConversationId(row.conversationId),
              messageId: toExternalId(row.messageId),
              sharedBy:
                row.sharedBy === null ? null : toExternalId(row.sharedBy),
              sharedAt: row.sharedAt,
            };
          })
          .filter((entry) => query.kind === "all" || entry.kind === query.kind)
          .toSorted(SORTS[query.sort])
          .slice(0, FILES_CAP);
        return {
          files: entries,
          members: await loadMembers(
            db,
            keys,
            workspaceOf(viewer),
            entries.flatMap((entry) => entry.sharedBy ?? [])
          ),
        };
      });

    const huddles: ChatSurfaceReadsShape["huddles"] = (viewer, join) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        traced("huddles")(viewer, async (keys) => {
          const rows = await db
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
            .limit(HUDDLES_CAP);
          const notes = await loadNotes(
            db,
            rows.map((row) => row.message)
          );
          const { live, recent } = partitionHuddles(
            keys,
            rows,
            notes,
            now,
            join
          );
          return {
            live,
            recent,
            members: await loadMembers(
              db,
              keys,
              workspaceOf(viewer),
              [...live, ...recent].flatMap((entry) => entry.memberIds)
            ),
          };
        })
      );

    const sent: ChatSurfaceReadsShape["sent"] = (viewer) =>
      traced("sent")(viewer, async (keys) => {
        const rows = await db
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
          .limit(SENT_CAP);
        return messageList(
          keys,
          viewer,
          rows.map((row) => row.message)
        );
      });

    const pinned: ChatSurfaceReadsShape["pinned"] = (viewer, conversationId) =>
      traced("pinned")(viewer, async (keys) => {
        const rows = await db
          .select()
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.conversationId, conversationId),
              eq(chatMessage.isPinned, true),
              isNull(chatMessage.deletedAt)
            )
          )
          .orderBy(desc(chatMessage.sentAt), desc(chatMessage.externalId));
        return messageList(keys, viewer, rows);
      });

    const members: ChatSurfaceReadsShape["members"] = (viewer, memberIds) =>
      traced("members")(viewer, (keys) =>
        loadMembers(db, keys, workspaceOf(viewer), memberIds)
      );

    return ChatSurfaceReads.of({ files, huddles, members, pinned, sent });
  })
);
