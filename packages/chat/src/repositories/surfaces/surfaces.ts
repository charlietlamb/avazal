import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatFile,
  chatMembership,
  chatMessage,
  chatMessageFile,
  documentBinding,
} from "@avazal/db/schema";
import type { Member } from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  type ConversationId,
  ConversationId as ConversationIdSchema,
  type ExternalId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { SystemEvent } from "@avazal/schema/chat/messages/message";
import type {
  AssignedTodos,
  CanvasDirectory,
  CanvasEntry,
  FileEntry,
  FileFilter,
  FileSort,
  FilesPage,
  HuddleEntry,
  HuddlesPage,
  MessageList,
} from "@avazal/schema/chat/surfaces";
import { DocumentId } from "@avazal/schema/documents/documents";
import type { ProviderLink } from "@avazal/schema/providers/link";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { fileKind, modesOf } from "../../domain/messages/file-kind";
import { messageKey } from "../../domain/messages/message-key";
import { keyed } from "../db/keyed";
import {
  type MessageRow,
  messageColumns,
  type OpenedConversation,
  type OpenedMessage,
} from "../db/rows";
import type { Db } from "../db/tx";
import type { ConversationViewer, Viewer } from "../db/viewer";
import { hydrateMessages, loadMembers, membersOf } from "../hydrate/hydrate";
import { heldBy } from "../members/membership";
import { fileTextQuery } from "../messages/file-text";
import {
  type VisibleFileFilter,
  visibleFileRanks,
  visibleFiles,
} from "../messages/visible-files";
import {
  ChatConversations,
  ChatFiles,
  ChatMessages,
} from "../sealing/sealed-tables";
import { assignedTaskRows } from "../tasks/task-rows";

const FILES_CAP = 200;
const HUDDLES_CAP = 50;
const SENT_CAP = 100;
const LIVE_WINDOW_MS = 24 * 60 * 60 * 1000;

const toConversationId = Schema.decodeUnknownSync(ConversationIdSchema);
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
  readonly canvases: (viewer: Viewer) => Effect.Effect<CanvasDirectory>;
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
  readonly pinned: (viewer: ConversationViewer) => Effect.Effect<MessageList>;
  readonly sent: (viewer: Viewer) => Effect.Effect<MessageList>;
  readonly todos: (viewer: Viewer) => Effect.Effect<AssignedTodos>;
}

export class ChatSurfaceReads extends Context.Tag(
  "@avazal/chat/ChatSurfaceReads"
)<ChatSurfaceReads, ChatSurfaceReadsShape>() {}

const memberOf = (viewer: Viewer) => heldBy(viewer.accountId);

const ofKind = (kind: FileFilter) => (file: Parameters<typeof fileKind>[0]) =>
  kind === "all" || fileKind(file) === kind;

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

const byTitle = (left: CanvasEntry, right: CanvasEntry) =>
  (left.title ?? "").localeCompare(right.title ?? "", undefined, {
    sensitivity: "base",
  }) || left.fileId.localeCompare(right.fileId);

const titled = (title: string | null | undefined) => title?.trim() || null;

const isDocumentId = Schema.is(DocumentId);

const TAB_ENTRIES: Partial<Record<string, CanvasEntry["kind"]>> = {
  canvas: "canvas",
  list: "list",
};

const SHARED_ENTRIES: Partial<Record<string, CanvasEntry["kind"]>> = {
  canvases: "canvas",
  lists: "list",
};

const SHARED_MODES = modesOf(new Set(Object.keys(SHARED_ENTRIES)));

const tabEntries = (
  conversations: readonly OpenedConversation[]
): readonly CanvasEntry[] =>
  conversations.flatMap((row) =>
    row.properties.tabs.flatMap((tab) => {
      const kind = TAB_ENTRIES[tab.kind];
      return kind === undefined || tab.fileId === null
        ? []
        : [
            {
              kind,
              fileId: tab.fileId,
              title: titled(tab.label),
              conversationId: toConversationId(row.id),
              documentId: null,
            },
          ];
    })
  );

const sharedEntries = (
  shared: readonly Omit<FileEntry, "kind">[],
  held: ReadonlySet<string>
): readonly CanvasEntry[] =>
  shared.flatMap(({ conversationId, file }) => {
    const kind = SHARED_ENTRIES[fileKind(file)];
    return conversationId === null ||
      !held.has(conversationId) ||
      kind === undefined
      ? []
      : [
          {
            kind,
            fileId: file.id,
            title: titled(file.title) ?? titled(file.name),
            conversationId,
            documentId: null,
          },
        ];
  });

const canvasEntries = (
  conversations: readonly OpenedConversation[],
  shared: readonly Omit<FileEntry, "kind">[]
) => {
  const found = new Map<ExternalId, CanvasEntry>();
  const held = new Set(conversations.map((row) => row.id));
  for (const entry of [
    ...tabEntries(conversations),
    ...sharedEntries(shared, held),
  ]) {
    if (!found.has(entry.fileId)) {
      found.set(entry.fileId, entry);
    }
  }
  return found;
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
        keyed(
          [chatMessageFile.conversationId, chatMessageFile.messageId],
          rows.map((row) => [row.conversationId, row.externalId])
        )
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

    const newestFileIds = (
      viewer: Viewer,
      filter: VisibleFileFilter,
      kind: FileFilter
    ) =>
      Effect.map(visibleFileRanks(db, viewer, filter), (rows) =>
        rows
          .filter(ofKind(kind))
          .toSorted(
            (left, right) => right.sharedAt.getTime() - left.sharedAt.getTime()
          )
          .slice(0, FILES_CAP)
          .map((row) => row.externalId)
      );

    const files: ChatSurfaceReadsShape["files"] = (viewer, query) =>
      Effect.gen(function* () {
        const filter: VisibleFileFilter = {
          text: query.query ?? "",
          ...(query.conversationId === undefined
            ? {}
            : { conversationId: query.conversationId }),
        };
        const found = yield* visibleFiles(
          db,
          sealed,
          viewer,
          fileTextQuery(filter.text) === null && query.sort === "recent"
            ? {
                ...filter,
                fileIds: yield* newestFileIds(viewer, filter, query.kind),
              }
            : filter
        );
        const entries = found
          .map((entry): FileEntry => ({ ...entry, kind: fileKind(entry.file) }))
          .filter((entry) => ofKind(query.kind)(entry.file))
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

    const heldConversations = (viewer: Viewer) =>
      Effect.flatMap(
        Effect.promise(() =>
          db
            .select({ conversation: chatConversation })
            .from(chatConversation)
            .innerJoin(
              chatMembership,
              eq(chatMembership.conversationId, chatConversation.id)
            )
            .where(
              and(
                eq(chatConversation.workspaceId, viewer.workspace.id),
                eq(chatConversation.isArchived, false),
                memberOf(viewer)
              )
            )
        ),
        (rows) =>
          sealed.open(
            ChatConversations,
            rows.map((row) => row.conversation)
          )
      );

    const canvasDocuments = (viewer: Viewer, fileIds: readonly ExternalId[]) =>
      fileIds.length === 0
        ? Effect.succeed(new Map<ExternalId, DocumentId>())
        : Effect.map(
            Effect.promise(() =>
              db
                .select({
                  documentId: documentBinding.documentId,
                  fileId: documentBinding.remoteObjectId,
                })
                .from(documentBinding)
                .where(
                  and(
                    eq(
                      documentBinding.organizationId,
                      viewer.workspace.organizationId
                    ),
                    eq(documentBinding.workspaceId, viewer.workspace.id),
                    eq(documentBinding.provider, "slack"),
                    inArray(documentBinding.remoteObjectId, [...fileIds])
                  )
                )
            ),
            (rows) =>
              new Map(
                rows.flatMap(({ documentId, fileId }) =>
                  isDocumentId(documentId)
                    ? [[toExternalId(fileId), documentId] as const]
                    : []
                )
              )
          );

    const canvases: ChatSurfaceReadsShape["canvases"] = (viewer) =>
      Effect.gen(function* () {
        const [conversations, shared] = yield* Effect.all(
          [
            heldConversations(viewer),
            visibleFiles(db, sealed, viewer, {
              activeConversationsOnly: true,
              modes: SHARED_MODES,
              text: "",
            }),
          ],
          { concurrency: 2 }
        );
        const found = canvasEntries(conversations, shared);
        const [titles, documents] = yield* Effect.all(
          [
            fileTitles(
              workspaceOf(viewer),
              [...found.values()].flatMap((entry) =>
                entry.title === null ? [entry.fileId] : []
              )
            ),
            canvasDocuments(viewer, [...found.keys()]),
          ],
          { concurrency: 2 }
        );
        return {
          canvases: [...found.values()]
            .map((entry) => ({
              ...entry,
              title: entry.title ?? titles.get(entry.fileId) ?? null,
              documentId: documents.get(entry.fileId) ?? null,
            }))
            .toSorted(byTitle),
        };
      }).pipe(Effect.withSpan("ChatSurfaceReads.canvases"));

    const huddles: ChatSurfaceReadsShape["huddles"] = (viewer, join) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.gen(function* () {
          const rows = yield* Effect.promise(() =>
            db
              .select({
                message: messageColumns,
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
            .select({ message: messageColumns })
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

    const pinned: ChatSurfaceReadsShape["pinned"] = (viewer) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(chatMessage)
            .where(
              and(
                eq(chatMessage.conversationId, viewer.conversation.id),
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

    const todos: ChatSurfaceReadsShape["todos"] = (viewer) =>
      Effect.gen(function* () {
        const [rows, directory] = yield* Effect.all(
          [
            assignedTaskRows(db, sealed, viewer.workspace.id, viewer.memberId),
            canvases(viewer),
          ],
          { concurrency: 2 }
        );
        const lists = new Map(
          directory.canvases
            .filter((entry) => entry.kind === "list")
            .map((entry) => [entry.fileId, entry])
        );
        return {
          todos: rows.flatMap((row) => {
            const list = lists.get(toExternalId(row.fileId));
            return list === undefined
              ? []
              : [
                  {
                    conversationId: list.conversationId,
                    fileId: list.fileId,
                    itemId: toExternalId(row.itemId),
                    title: row.title,
                    listTitle: list.title,
                    done: row.done,
                    commentCount: row.commentCount,
                    updatedAt: row.updatedAt,
                  },
                ];
          }),
        };
      }).pipe(Effect.withSpan("ChatSurfaceReads.todos"));

    return ChatSurfaceReads.of({
      canvases,
      fileTitles,
      files,
      huddles,
      members,
      pinned,
      sent,
      todos,
    });
  })
);
