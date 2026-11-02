import { TaskViewStore } from "@avazal/chat/task-views";
import { ChatSurfaces } from "@avazal/chat-sync/chat-surfaces";
import { ChatTabTitles } from "@avazal/chat-sync/chat-tab-titles";
import { TaskCommentsService } from "@avazal/chat-sync/task-comments";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type {
  BookmarkPatch,
  BookmarkRequest,
  FileFilter,
  FileSort,
  TabTitlesQuery,
} from "@avazal/schema/chat-surfaces";
import { CurrentMember } from "@avazal/schema/principal";
import type { TaskCommentCreate } from "@avazal/schema/task-comments";
import {
  type TaskCreate,
  type TaskValueUpdate,
  type TaskView,
  taskSourceKey,
} from "@avazal/schema/tasks";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { answeredIn } from "./answered";

interface WorkspacePath {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}

interface ConversationPath {
  readonly path: { readonly conversationId: ConversationId };
}

interface BookmarkPath {
  readonly path: {
    readonly bookmarkId: ExternalId;
    readonly conversationId: ConversationId;
  };
}

interface FilePath {
  readonly path: {
    readonly conversationId: ConversationId;
    readonly fileId: ExternalId;
  };
}

interface FileQueryParams {
  readonly urlParams: {
    readonly kind: FileFilter;
    readonly query?: string | undefined;
    readonly sort: FileSort;
  };
}

const answered = answeredIn("ChatSurfacesApi");

const stored = <A, R>(
  name: string,
  effect: Effect.Effect<A, { readonly _tag: "WriteNotFound" }, R>
) =>
  effect.pipe(
    Effect.catchTag("WriteNotFound", () =>
      Effect.fail(new HttpApiError.NotFound())
    ),
    Effect.withSpan(`ChatSurfacesApi.${name}`)
  );

const surfaces = Effect.zip(ChatSurfaces, CurrentMember);

const fileQuery = ({ urlParams }: FileQueryParams) => ({
  kind: urlParams.kind,
  sort: urlParams.sort,
  ...(urlParams.query === undefined ? {} : { query: urlParams.query }),
});

export const chatWorkspaceFiles = (request: WorkspacePath & FileQueryParams) =>
  stored(
    "files",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.files(session, request.path.workspaceId, fileQuery(request))
    )
  ).pipe(Effect.annotateLogs(request.path));

export const chatConversationFiles = (
  request: ConversationPath & FileQueryParams
) =>
  stored(
    "conversationFiles",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.conversationFiles(
        session,
        request.path.conversationId,
        fileQuery(request)
      )
    )
  ).pipe(Effect.annotateLogs(request.path));

export const chatHuddles = ({ path }: WorkspacePath) =>
  stored(
    "huddles",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.huddles(session, path.workspaceId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatSent = ({ path }: WorkspacePath) =>
  stored(
    "sent",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.sent(session, path.workspaceId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatPins = ({ path }: ConversationPath) =>
  answered(
    "pins",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.pins(session, path.conversationId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatBookmarks = ({ path }: ConversationPath) =>
  answered(
    "bookmarks",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.bookmarks(session, path.conversationId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatAddBookmark = ({
  path,
  payload,
}: ConversationPath & { readonly payload: BookmarkRequest }) =>
  answered(
    "addBookmark",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.addBookmark(session, path.conversationId, payload)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatEditBookmark = ({
  path,
  payload,
}: BookmarkPath & { readonly payload: BookmarkPatch }) =>
  answered(
    "editBookmark",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.editBookmark(session, path.conversationId, path.bookmarkId, payload)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatRemoveBookmark = ({ path }: BookmarkPath) =>
  answered(
    "removeBookmark",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.removeBookmark(session, path.conversationId, path.bookmarkId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatCanvas = ({ path }: FilePath) =>
  answered(
    "canvas",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.canvas(session, path.conversationId, path.fileId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatTabTitles = ({
  path,
  urlParams,
}: ConversationPath & { readonly urlParams: TabTitlesQuery }) =>
  answered(
    "tabTitles",
    Effect.flatMap(
      Effect.zip(ChatTabTitles, CurrentMember),
      ([titles, session]) =>
        titles.titles(session, path.conversationId, urlParams.fileIds)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatTasks = ({ path }: FilePath) =>
  answered(
    "tasks",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.tasks(session, path.conversationId, path.fileId)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatCreateTask = ({
  path,
  payload,
}: FilePath & { readonly payload: TaskCreate }) =>
  answered(
    "createTask",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.createTask(session, path.conversationId, path.fileId, payload)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatUpdateTask = ({
  path,
  payload,
}: {
  readonly path: FilePath["path"] & { readonly itemId: ExternalId };
  readonly payload: TaskValueUpdate;
}) =>
  answered(
    "updateTask",
    Effect.flatMap(surfaces, ([chat, session]) =>
      chat.updateTask(
        session,
        path.conversationId,
        path.fileId,
        path.itemId,
        payload
      )
    )
  ).pipe(Effect.annotateLogs(path));

const viewKey = (path: FilePath["path"]) =>
  taskSourceKey({ _tag: "SlackList", ...path });

const comments = Effect.zip(TaskCommentsService, CurrentMember);

type ItemPath = FilePath["path"] & { readonly itemId: ExternalId };

export const chatTaskComments = ({ path }: { readonly path: ItemPath }) =>
  answered(
    "taskComments",
    Effect.flatMap(comments, ([service, session]) =>
      service.comments(session, path.conversationId, path.fileId, path.itemId)
    )
  );

export const chatCommentOnTask = ({
  path,
  payload,
}: {
  readonly path: ItemPath;
  readonly payload: TaskCommentCreate;
}) =>
  answered(
    "commentOnTask",
    Effect.flatMap(comments, ([service, session]) =>
      service.comment(
        session,
        path.conversationId,
        path.fileId,
        path.itemId,
        payload.content
      )
    )
  );

const views = Effect.zip(TaskViewStore, CurrentMember);

export const chatTaskView = ({ path }: FilePath) =>
  Effect.flatMap(views, ([store, session]) =>
    store.get(session, viewKey(path))
  ).pipe(
    Effect.withSpan("ChatSurfacesApi.taskView"),
    Effect.annotateLogs(path)
  );

export const chatSaveTaskView = ({
  path,
  payload,
}: FilePath & { readonly payload: TaskView }) =>
  Effect.flatMap(views, ([store, session]) =>
    store.set(session, viewKey(path), payload)
  ).pipe(
    Effect.withSpan("ChatSurfacesApi.saveTaskView"),
    Effect.annotateLogs(path)
  );
