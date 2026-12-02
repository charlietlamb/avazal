import type { FileSource } from "@avazal/chat/domain/changes";
import {
  type ChatWriteError,
  type FileUnreachable,
  Rejected,
} from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type {
  ChangePage,
  FileBody,
  FileVariant,
} from "@avazal/chat/ports/chat-provider-types";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import {
  ChatSurfaceReads,
  type FileQuery,
} from "@avazal/chat/repositories/surfaces/surfaces";
import type { ChatCapabilities } from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import type {
  AssignedTodos,
  Bookmark,
  BookmarkList,
  BookmarkPatch,
  BookmarkRequest,
  CanvasDirectory,
  CanvasDocument,
  CreatedSurface,
  FilesPage,
  HuddlesPage,
  MessageList,
  SurfaceCreate,
} from "@avazal/schema/chat/surfaces";
import type { Session } from "@avazal/schema/principal";
import type {
  ProviderLink,
  ProviderTarget,
} from "@avazal/schema/providers/link";
import {
  type Task,
  type TaskCreate,
  type TaskField,
  type TaskFilesAttach,
  type TaskSource,
  type TaskValueUpdate,
  taskDone,
  taskMemberIds,
} from "@avazal/schema/tasks/tasks";
import {
  checkboxOnly,
  progressOf,
  TODO_PROGRESS_FIELD,
} from "@avazal/schema/tasks/todo-progress";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { newlyPinned, unpinned } from "../../domain/pin-changes";
import {
  type ConversationWriter,
  WriteContext,
  type WriteError,
  type WriteNotFound,
  type Writer,
} from "../writes/write-context";
import { surfaceFiles } from "./chat-surface-files";
import { FetchKey } from "./fetch-key";
import { makeFreshReads } from "./fresh-reads";
import { listFields } from "./list-fields";
import { ListReads } from "./list-reads";
import { makeTodoProgressStore } from "./todo-progress-store";

type Surface<A> = Effect.Effect<A, WriteError>;
type Stored<A> = Effect.Effect<A, WriteNotFound>;
type WithSourceWorkspace<A> = A & { readonly sourceWorkspaceId?: string };

type Gated = "bookmarks" | "canvases" | "huddles" | "lists" | "pins";

export type SurfaceFileQuery = Omit<FileQuery, "conversationId">;

export interface ChatSurfacesShape {
  readonly addBookmark: (
    session: Session,
    conversationId: ConversationId,
    request: BookmarkRequest
  ) => Surface<Bookmark>;
  readonly attachTaskFiles: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId,
    attach: TaskFilesAttach
  ) => Surface<WithSourceWorkspace<Task>>;
  readonly bookmarks: (
    session: Session,
    conversationId: ConversationId
  ) => Surface<BookmarkList>;
  readonly canvas: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId
  ) => Surface<CanvasDocument>;
  readonly canvases: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Stored<CanvasDirectory>;
  readonly conversationFiles: (
    session: Session,
    conversationId: ConversationId,
    query: SurfaceFileQuery
  ) => Stored<FilesPage>;
  readonly createSurface: (
    session: Session,
    conversationId: ConversationId,
    request: SurfaceCreate
  ) => Surface<CreatedSurface>;
  readonly createTask: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    create: TaskCreate
  ) => Surface<WithSourceWorkspace<Task>>;
  readonly deleteTask: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId
  ) => Surface<void>;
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
  readonly taskFields: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId
  ) => Surface<readonly TaskField[]>;
  readonly tasks: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    options?: { readonly recent?: boolean }
  ) => Surface<
    WithSourceWorkspace<TaskSource> & { readonly listOwner?: boolean }
  >;
  readonly todos: (
    session: Session,
    workspaceId: ChatWorkspaceId
  ) => Stored<AssignedTodos>;
  readonly updateTask: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId,
    update: TaskValueUpdate
  ) => Surface<WithSourceWorkspace<Task>>;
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
  target: ProviderTarget
): ProviderLink | null =>
  writer.capabilities.linkOut === null
    ? null
    : writer.provider.linkOut(
        toExternalId(writer.viewer.workspace.externalId),
        target
      );

const SURFACE_KIND = { Canvas: "canvas", List: "list" } as const;
const GATE = { canvas: "canvases", list: "lists" } as const;

const NO_TASK_FILES = new Rejected({
  reason: "This workspace can't attach files to items",
});

const pinsSkipped = (reason: string) =>
  Effect.logWarning("chat pins refresh skipped").pipe(
    Effect.annotateLogs({ reason }),
    Effect.as(Option.none<ChangePage>())
  );

const progressScope = (writer: ConversationWriter, fileId: ExternalId) => ({
  organizationId: writer.scope.organizationId,
  sourceWorkspaceId: writer.viewer.workspace.externalId,
  sourceListId: fileId,
  sourceProvider: "slack" as const,
});

const SLACK_REVISION_SETTLE_MS = 1000;

const BOOKMARK_READ_TTL = Duration.seconds(60);

export const ChatSurfacesLive = Layer.effect(
  ChatSurfaces,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const reads = yield* ChatSurfaceReads;
    const store = yield* ChatStore;
    const lists = yield* ListReads;
    const progress = yield* makeTodoProgressStore;
    const bookmarkReads = yield* makeFreshReads<
      readonly Bookmark[],
      WriteError
    >(BOOKMARK_READ_TTL);
    const readList = (
      writer: ConversationWriter,
      fileId: ExternalId,
      recent: boolean
    ) =>
      lists.read(
        new FetchKey(
          writer.viewer.accountId,
          fileId,
          writer.run((chat) => chat.tasks(fileId))
        ),
        !recent
      );
    const patchTasks = (
      writer: ConversationWriter,
      fileId: ExternalId,
      update: (tasks: readonly Task[]) => readonly Task[]
    ) =>
      lists.patch(
        fileId,
        (content) => ({ ...content, tasks: update(content.tasks) }),
        writer.viewer.memberId
      );

    const replaceTask = (
      writer: ConversationWriter,
      fileId: ExternalId,
      task: Task
    ) =>
      Effect.as(
        patchTasks(writer, fileId, (tasks) =>
          tasks.map((current) =>
            current.id === task.id
              ? { ...task, comments: current.comments }
              : current
          )
        ),
        { ...task, sourceWorkspaceId: writer.viewer.workspace.externalId }
      );

    const gated = (
      session: Session,
      conversationId: ConversationId,
      feature: Gated
    ) =>
      Effect.tap(context.inConversation(session, conversationId), (writer) =>
        supports(writer.capabilities, feature)
      );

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
          return yield* reads.pinned(writer.viewer);
        }
        const page = fetched.value;
        const before = yield* reads.pinned(writer.viewer);
        yield* store.apply(writer.workspaceId, [
          ...newlyPinned(before, page.changes),
          ...unpinned(writer.conversationExternalId, before, page.changes),
        ]);
        return yield* reads.pinned(writer.viewer);
      }).pipe(Effect.withSpan("ChatSurfaces.pins"));

    const bookmarks: ChatSurfacesShape["bookmarks"] = (
      session,
      conversationId
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "bookmarks");
        return {
          bookmarks: yield* bookmarkReads.read(
            new FetchKey(
              writer.viewer.accountId,
              writer.conversationExternalId,
              writer.run((chat) =>
                chat.bookmarks(writer.conversationExternalId)
              )
            )
          ),
        };
      }).pipe(Effect.withSpan("ChatSurfaces.bookmarks"));

    const changeBookmarks = <A>(
      session: Session,
      conversationId: ConversationId,
      change: (
        chat: ChatSession,
        conversation: ExternalId
      ) => Effect.Effect<A, ChatWriteError>
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "bookmarks");
        const changed = yield* writer.run((chat) =>
          change(chat, writer.conversationExternalId)
        );
        yield* bookmarkReads.forget(writer.conversationExternalId);
        return changed;
      });

    const addBookmark: ChatSurfacesShape["addBookmark"] = (
      session,
      conversationId,
      request
    ) =>
      changeBookmarks(session, conversationId, (chat, conversation) =>
        chat.addBookmark(conversation, request)
      ).pipe(Effect.withSpan("ChatSurfaces.addBookmark"));

    const editBookmark: ChatSurfacesShape["editBookmark"] = (
      session,
      conversationId,
      bookmarkId,
      patch
    ) =>
      changeBookmarks(session, conversationId, (chat, conversation) =>
        chat.editBookmark(conversation, bookmarkId, patch)
      ).pipe(Effect.withSpan("ChatSurfaces.editBookmark"));

    const removeBookmark: ChatSurfacesShape["removeBookmark"] = (
      session,
      conversationId,
      bookmarkId
    ) =>
      changeBookmarks(session, conversationId, (chat, conversation) =>
        chat.removeBookmark(conversation, bookmarkId)
      ).pipe(Effect.withSpan("ChatSurfaces.removeBookmark"));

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
          link: providerLink(writer, { _tag: "Canvas", fileId }),
        };
      }).pipe(Effect.withSpan("ChatSurfaces.canvas"));

    const createSurface: ChatSurfacesShape["createSurface"] = (
      session,
      conversationId,
      request
    ) =>
      Effect.gen(function* () {
        const kind = SURFACE_KIND[request._tag];
        const writer = yield* gated(session, conversationId, GATE[kind]);
        const fileId = yield* writer.run((chat) =>
          chat.createSurface(writer.conversationExternalId, request)
        );
        yield* writer
          .run((chat) => chat.conversationInfo(writer.conversationExternalId))
          .pipe(
            Effect.flatMap((page) =>
              store.apply(writer.workspaceId, page.changes)
            ),
            Effect.catchAll((error) =>
              Effect.logWarning("chat surface tab refresh skipped").pipe(
                Effect.annotateLogs({ reason: error._tag })
              )
            )
          );
        return {
          kind,
          fileId,
          title: request.title,
          conversationId,
          documentId: null,
          link: providerLink(writer, { _tag: request._tag, fileId }),
        };
      }).pipe(
        Effect.withSpan("ChatSurfaces.createSurface"),
        Effect.annotateLogs({ conversationId, kind: request._tag })
      );

    const taskFields: ChatSurfacesShape["taskFields"] = (
      session,
      conversationId,
      fileId
    ) =>
      Effect.flatMap(gated(session, conversationId, "lists"), (writer) =>
        writer.run((chat) => listFields(chat, fileId))
      ).pipe(
        Effect.withSpan("ChatSurfaces.taskFields"),
        Effect.annotateLogs({ conversationId, fileId })
      );

    const tasks: ChatSurfacesShape["tasks"] = (
      session,
      conversationId,
      fileId,
      options
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "lists");
        const content = yield* readList(
          writer,
          fileId,
          options?.recent === true
        );
        const tasks = yield* progress.project(
          progressScope(writer, fileId),
          content.fields,
          content.tasks
        );
        return {
          ref: { _tag: "SlackList" as const, conversationId, fileId },
          ...content,
          tasks,
          sourceWorkspaceId: writer.viewer.workspace.externalId,
          listOwner: content.owner === writer.viewer.memberId,
          members: yield* reads.members(
            writer.viewer,
            taskMemberIds(content.tasks)
          ),
          link: providerLink(writer, { _tag: "List", fileId }),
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
        const task = yield* writer.run((chat) =>
          chat.createTask(fileId, create)
        );
        yield* patchTasks(writer, fileId, (tasks) => [...tasks, task]);
        return {
          ...task,
          sourceWorkspaceId: writer.viewer.workspace.externalId,
        };
      }).pipe(
        Effect.withSpan("ChatSurfaces.createTask"),
        Effect.annotateLogs({ conversationId, fileId })
      );

    const deleteTask: ChatSurfacesShape["deleteTask"] = (
      session,
      conversationId,
      fileId,
      itemId
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "lists");
        yield* writer.run((chat) => chat.deleteTask(fileId, itemId));
        yield* progress.clear(progressScope(writer, fileId), itemId);
        yield* patchTasks(writer, fileId, (tasks) =>
          tasks.filter((task) => task.id !== itemId)
        );
      }).pipe(
        Effect.withSpan("ChatSurfaces.deleteTask"),
        Effect.annotateLogs({ conversationId, fileId })
      );

    const updateProgress = (
      writer: ConversationWriter,
      fileId: ExternalId,
      itemId: ExternalId,
      update: TaskValueUpdate
    ) =>
      Effect.gen(function* () {
        const next = progressOf(update.value);
        if (update.value._tag !== "Empty" && next === undefined) {
          return yield* new Rejected({
            reason: "Choose In progress, Blocked, or Open",
          });
        }
        const list = yield* readList(writer, fileId, false);
        const listed = list.tasks.find((task) => task.id === itemId);
        if (
          listed === undefined ||
          listed.archived ||
          !checkboxOnly(list.fields)
        ) {
          return yield* new Rejected({
            reason:
              "Avazal progress is only available on active checkbox-only Todos",
          });
        }
        const fetch = writer.run(
          (chat) =>
            chat.taskForProgress?.(fileId, itemId) ??
            Effect.fail(
              new Rejected({
                reason: "Slack did not confirm edit access to this item",
              })
            )
        );
        let current = yield* fetch;
        if (
          current.task.updatedAt !== null &&
          current.task.updatedAt.getTime() + SLACK_REVISION_SETTLE_MS >
            (yield* Clock.currentTimeMillis)
        ) {
          current = yield* Effect.sleep(SLACK_REVISION_SETTLE_MS).pipe(
            Effect.zipRight(fetch)
          );
        }
        const { fields, task } = current;
        if (
          !checkboxOnly(fields) ||
          taskDone(fields, task) !== false ||
          task.updatedAt === null
        ) {
          return yield* new Rejected({
            reason:
              "Avazal progress requires an open checkbox-only Todo with a current Slack revision",
          });
        }
        if (
          task.updatedAt.getTime() + SLACK_REVISION_SETTLE_MS >
          (yield* Clock.currentTimeMillis)
        ) {
          return yield* new Rejected({
            reason:
              "This Todo is changing in Slack; read it again before setting progress",
          });
        }
        const saved = yield* progress.write(
          progressScope(writer, fileId),
          itemId,
          task.updatedAt,
          next
        );
        if (!saved) {
          return yield* new Rejected({
            reason:
              "This Todo was archived or its progress changed; read it again",
          });
        }
        const written = yield* replaceTask(writer, fileId, {
          ...task,
          comments: listed.comments,
        });
        return {
          ...written,
          ...(next === undefined ? {} : { progress: next }),
        };
      });

    const updateTask: ChatSurfacesShape["updateTask"] = (
      session,
      conversationId,
      fileId,
      itemId,
      update
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "lists");
        if (update.fieldId === TODO_PROGRESS_FIELD) {
          return yield* updateProgress(writer, fileId, itemId, update);
        }
        const task = yield* writer.run((chat) =>
          chat.updateTask(fileId, itemId, update)
        );
        if (update.value._tag === "Checkbox" || update.value._tag === "Empty") {
          yield* progress.clear(progressScope(writer, fileId), itemId);
        }
        return yield* replaceTask(writer, fileId, task);
      }).pipe(
        Effect.withSpan("ChatSurfaces.updateTask"),
        Effect.annotateLogs({ conversationId, fileId, itemId })
      );

    const attachTaskFiles: ChatSurfacesShape["attachTaskFiles"] = (
      session,
      conversationId,
      fileId,
      itemId,
      attach
    ) =>
      Effect.gen(function* () {
        const writer = yield* gated(session, conversationId, "lists");
        const task = yield* writer.run((chat) =>
          chat.attachTaskFiles === undefined
            ? Effect.fail(NO_TASK_FILES)
            : chat.attachTaskFiles(fileId, itemId, attach)
        );
        return yield* replaceTask(writer, fileId, task);
      }).pipe(
        Effect.withSpan("ChatSurfaces.attachTaskFiles"),
        Effect.annotateLogs({
          conversationId,
          fileId,
          itemId,
          files: attach.fileIds.length,
        })
      );

    const { canvases, conversationFiles, fileBody, files } =
      yield* surfaceFiles;

    const huddles: ChatSurfacesShape["huddles"] = (session, workspaceId) =>
      Effect.flatMap(context.inWorkspace(session, workspaceId), (writer) =>
        reads.huddles(writer.viewer, (conversationExternalId) =>
          writer.capabilities.huddles
            ? providerLink(writer, {
                _tag: "Conversation",
                conversationId: conversationExternalId,
              })
            : null
        )
      ).pipe(Effect.withSpan("ChatSurfaces.huddles"));

    const sent: ChatSurfacesShape["sent"] = (session, workspaceId) =>
      Effect.flatMap(context.inWorkspace(session, workspaceId), (writer) =>
        reads.sent(writer.viewer)
      ).pipe(Effect.withSpan("ChatSurfaces.sent"));

    const todos: ChatSurfacesShape["todos"] = (session, workspaceId) =>
      Effect.flatMap(context.inWorkspace(session, workspaceId), (writer) =>
        reads.todos(writer.viewer)
      ).pipe(Effect.withSpan("ChatSurfaces.todos"));

    return ChatSurfaces.of({
      addBookmark,
      attachTaskFiles,
      bookmarks,
      canvas,
      canvases,
      conversationFiles,
      editBookmark,
      fileBody,
      files,
      huddles,
      taskFields,
      tasks,
      createSurface,
      createTask,
      deleteTask,
      pins,
      removeBookmark,
      sent,
      todos,
      updateTask,
    });
  })
);
