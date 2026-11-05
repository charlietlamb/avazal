import type { ChatChange, FileSource } from "@avazal/chat/changes";
import type {
  ChangePage,
  FileBody,
  FileVariant,
} from "@avazal/chat/chat-provider";
import { ChatStore } from "@avazal/chat/chat-store";
import {
  ChatSurfaceReads,
  type FileQuery,
} from "@avazal/chat/chat-surface-reads";
import { FileUnreachable, Rejected } from "@avazal/chat/errors";
import type { ChatCapabilities } from "@avazal/schema/chat";
import {
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type {
  Bookmark,
  BookmarkList,
  BookmarkPatch,
  BookmarkRequest,
  CanvasDocument,
  FilesPage,
  HuddlesPage,
  MessageList,
} from "@avazal/schema/chat-surfaces";
import type { Session } from "@avazal/schema/principal";
import type { ProviderLink } from "@avazal/schema/provider-link";
import {
  type Task,
  type TaskCreate,
  type TaskSource,
  type TaskValueUpdate,
  taskMemberIds,
} from "@avazal/schema/tasks";
import {
  Context,
  Duration,
  Effect,
  Either,
  Layer,
  Option,
  Schema,
} from "effect";
import {
  type ConversationWriter,
  WriteContext,
  type WriteError,
  type WriteNotFound,
  type Writer,
} from "./write-context";

const FILE_RETRY_AFTER = Duration.seconds(1);

type Surface<A> = Effect.Effect<A, WriteError>;
type Stored<A> = Effect.Effect<A, WriteNotFound>;

type Gated = "bookmarks" | "canvases" | "huddles" | "lists" | "pins";

const toExternalId = Schema.decodeSync(ExternalId);

export type SurfaceFileQuery = Omit<FileQuery, "conversationId">;

export interface ChatSurfacesShape {
  readonly addBookmark: (
    session: Session,
    conversationId: ConversationId,
    request: BookmarkRequest
  ) => Surface<Bookmark>;
  readonly bookmarks: (
    session: Session,
    conversationId: ConversationId
  ) => Surface<BookmarkList>;
  readonly canvas: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId
  ) => Surface<CanvasDocument>;
  readonly conversationFiles: (
    session: Session,
    conversationId: ConversationId,
    query: SurfaceFileQuery
  ) => Stored<FilesPage>;
  readonly createTask: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    create: TaskCreate
  ) => Surface<Task>;
  readonly editBookmark: (
    session: Session,
    conversationId: ConversationId,
    bookmarkId: ExternalId,
    patch: BookmarkPatch
  ) => Surface<Bookmark>;
  readonly fileBody: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    fileId: ExternalId,
    variant: FileVariant,
    options: {
      readonly mimeType?: string;
      readonly range?: string;
      readonly source?: FileSource;
    }
  ) => Effect.Effect<FileBody, WriteError | FileUnreachable>;
  readonly files: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    query: SurfaceFileQuery
  ) => Stored<FilesPage>;
  readonly huddles: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Stored<HuddlesPage>;
  readonly pins: (
    session: Session,
    conversationId: ConversationId
  ) => Surface<MessageList>;
  readonly removeBookmark: (
    session: Session,
    conversationId: ConversationId,
    bookmarkId: ExternalId
  ) => Surface<void>;
  readonly sent: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Stored<MessageList>;
  readonly tasks: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId
  ) => Surface<TaskSource>;
  readonly updateTask: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId,
    update: TaskValueUpdate
  ) => Surface<Task>;
}

export class ChatSurfaces extends Context.Tag("@avazal/chat-sync/ChatSurfaces")<
  ChatSurfaces,
  ChatSurfacesShape
>() {}

const supports = (
  capabilities: ChatCapabilities,
  feature: Gated
): Effect.Effect<void, Rejected> =>
  capabilities[feature]
    ? Effect.void
    : Effect.fail(
        new Rejected({
          reason: `${capabilities.linkOut?.label ?? "This workspace"} doesn't support ${feature}`,
        })
      );

const providerLink = (
  writer: Writer,
  conversationExternalId: string,
  huddle?: true
): ProviderLink | null =>
  writer.capabilities.linkOut === null
    ? null
    : writer.provider.linkOut({
        workspaceExternalId: toExternalId(writer.viewer.workspace.externalId),
        conversationId: toExternalId(conversationExternalId),
        ...(huddle === undefined ? {} : { huddle }),
      });

const pinsSkipped = (reason: string) =>
  Effect.logWarning("chat pins refresh skipped").pipe(
    Effect.annotateLogs({ reason }),
    Effect.as(Option.none<ChangePage>())
  );

const newlyPinned = (
  stored: MessageList,
  changes: readonly ChatChange[]
): readonly ChatChange[] => {
  const knownMessages = new Set(stored.messages.map((message) => message.id));
  const knownFiles = new Set(
    stored.messages.flatMap((message) => message.files.map((file) => file.id))
  );
  return changes.filter((change) => {
    switch (change._tag) {
      case "MessageUpserted":
        return !knownMessages.has(change.message.id);
      case "ReactionsReplaced":
        return !knownMessages.has(change.messageId);
      case "FileUpserted":
        return !knownFiles.has(change.file.id);
      default:
        return true;
    }
  });
};

export const ChatSurfacesLive = Layer.effect(
  ChatSurfaces,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const reads = yield* ChatSurfaceReads;
    const store = yield* ChatStore;

    const gated = (
      session: Session,
      conversationId: ConversationId,
      feature: Gated
    ) =>
      Effect.tap(context.inConversation(session, conversationId), (writer) =>
        supports(writer.capabilities, feature)
      );

    const unpinned = (
      writer: ConversationWriter,
      stored: MessageList,
      changes: readonly ChatChange[]
    ): readonly ChatChange[] => {
      const pinnedNow = new Set(
        changes.flatMap((change) =>
          change._tag === "MessageUpserted" ? [change.message.id] : []
        )
      );
      return stored.messages
        .filter((message) => !pinnedNow.has(message.id))
        .map((message) => ({
          _tag: "MessagePinned",
          conversationId: writer.conversationExternalId,
          messageId: message.id,
          pinned: false,
        }));
    };

    const pins: ChatSurfacesShape["pins"] = (session, conversationId) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "pins");
        const fetched = yield* writer.run((chat) =>
          chat.pins(writer.conversationExternalId).pipe(
            Effect.map(Option.some),
            Effect.catchTags({
              RateLimited: (error) => pinsSkipped(error._tag),
              Transient: (error) => pinsSkipped(error.reason),
            })
          )
        );
        if (Option.isNone(fetched)) {
          return yield* reads.pinned(writer.viewer, conversationId);
        }
        const page = fetched.value;
        const before = yield* reads.pinned(writer.viewer, conversationId);
        yield* store.apply(writer.workspaceId, [
          ...newlyPinned(before, page.changes),
          ...unpinned(writer, before, page.changes),
        ]);
        return yield* reads.pinned(writer.viewer, conversationId);
      }).pipe(Effect.withSpan("ChatSurfaces.pins"));

    const bookmarks: ChatSurfacesShape["bookmarks"] = (
      session,
      conversationId
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "bookmarks");
        return {
          bookmarks: yield* writer.run((chat) =>
            chat.bookmarks(writer.conversationExternalId)
          ),
        };
      }).pipe(Effect.withSpan("ChatSurfaces.bookmarks"));

    const addBookmark: ChatSurfacesShape["addBookmark"] = (
      session,
      conversationId,
      request
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "bookmarks");
        return yield* writer.run((chat) =>
          chat.addBookmark(writer.conversationExternalId, request)
        );
      }).pipe(Effect.withSpan("ChatSurfaces.addBookmark"));

    const editBookmark: ChatSurfacesShape["editBookmark"] = (
      session,
      conversationId,
      bookmarkId,
      patch
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "bookmarks");
        return yield* writer.run((chat) =>
          chat.editBookmark(writer.conversationExternalId, bookmarkId, patch)
        );
      }).pipe(Effect.withSpan("ChatSurfaces.editBookmark"));

    const removeBookmark: ChatSurfacesShape["removeBookmark"] = (
      session,
      conversationId,
      bookmarkId
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "bookmarks");
        yield* writer.run((chat) =>
          chat.removeBookmark(writer.conversationExternalId, bookmarkId)
        );
      }).pipe(Effect.withSpan("ChatSurfaces.removeBookmark"));

    const canvas: ChatSurfacesShape["canvas"] = (
      session,
      conversationId,
      fileId
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "canvases");
        const content = yield* writer.run((chat) => chat.canvas(fileId));
        return {
          fileId,
          ...content,
          link: providerLink(writer, writer.conversationExternalId),
        };
      }).pipe(Effect.withSpan("ChatSurfaces.canvas"));

    const tasks: ChatSurfacesShape["tasks"] = (
      session,
      conversationId,
      fileId
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "lists");
        const content = yield* writer.run((chat) => chat.tasks(fileId));
        return {
          ref: { _tag: "SlackList" as const, conversationId, fileId },
          ...content,
          members: yield* reads.members(
            writer.viewer,
            taskMemberIds(content.tasks)
          ),
          link: providerLink(writer, writer.conversationExternalId),
        };
      }).pipe(
        Effect.withSpan("ChatSurfaces.tasks"),
        Effect.annotateLogs({ conversationId, fileId })
      );

    const createTask: ChatSurfacesShape["createTask"] = (
      session,
      conversationId,
      fileId,
      create
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "lists");
        return yield* writer.run((chat) => chat.createTask(fileId, create));
      }).pipe(
        Effect.withSpan("ChatSurfaces.createTask"),
        Effect.annotateLogs({ conversationId, fileId })
      );

    const updateTask: ChatSurfacesShape["updateTask"] = (
      session,
      conversationId,
      fileId,
      itemId,
      update
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "lists");
        return yield* writer.run((chat) =>
          chat.updateTask(fileId, itemId, update)
        );
      }).pipe(
        Effect.withSpan("ChatSurfaces.updateTask"),
        Effect.annotateLogs({ conversationId, fileId, itemId })
      );

    const fileBody: ChatSurfacesShape["fileBody"] = (
      session,
      workspaceId,
      fileId,
      variant,
      options
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        const outcome = yield* writer.run((chat) =>
          Effect.either(chat.fileStream(fileId, variant, options))
        );
        if (Either.isRight(outcome)) {
          return outcome.right;
        }
        const error = outcome.left;
        if (error._tag === "Transient" || error._tag === "RateLimited") {
          return yield* new FileUnreachable({
            retryAfter:
              error._tag === "RateLimited"
                ? error.retryAfter
                : FILE_RETRY_AFTER,
          });
        }
        return yield* writer.guard(Effect.fail(error));
      }).pipe(
        Effect.withSpan("ChatSurfaces.fileBody", {
          attributes: { fileId, variant },
        })
      );

    const files: ChatSurfacesShape["files"] = (session, workspaceId, query) =>
      Effect.flatMap(context.inWorkspace(session, workspaceId), (writer) =>
        reads.files(writer.viewer, query)
      ).pipe(Effect.withSpan("ChatSurfaces.files"));

    const conversationFiles: ChatSurfacesShape["conversationFiles"] = (
      session,
      conversationId,
      query
    ) =>
      Effect.flatMap(
        context.inConversation(session, conversationId),
        (writer) => reads.files(writer.viewer, { ...query, conversationId })
      ).pipe(Effect.withSpan("ChatSurfaces.conversationFiles"));

    const huddles: ChatSurfacesShape["huddles"] = (session, workspaceId) =>
      Effect.flatMap(context.inWorkspace(session, workspaceId), (writer) =>
        reads.huddles(writer.viewer, (conversationExternalId) =>
          writer.capabilities.huddles
            ? providerLink(writer, conversationExternalId, true)
            : null
        )
      ).pipe(Effect.withSpan("ChatSurfaces.huddles"));

    const sent: ChatSurfacesShape["sent"] = (session, workspaceId) =>
      Effect.flatMap(context.inWorkspace(session, workspaceId), (writer) =>
        reads.sent(writer.viewer)
      ).pipe(Effect.withSpan("ChatSurfaces.sent"));

    return ChatSurfaces.of({
      addBookmark,
      bookmarks,
      canvas,
      conversationFiles,
      editBookmark,
      fileBody,
      files,
      huddles,
      tasks,
      createTask,
      pins,
      removeBookmark,
      sent,
      updateTask,
    });
  })
);
