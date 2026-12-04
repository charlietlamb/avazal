import { TaskViewStore } from "@avazal/chat/repositories/surfaces/task-views";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { ChatTabTitles } from "@avazal/chat-sync/services/surfaces/chat-tab-titles";
import { TaskCommentsService } from "@avazal/chat-sync/services/tasks/task-comments";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  CanvasDirectory,
  FileFilter,
  FileSort,
} from "@avazal/schema/chat/surfaces";
import { CurrentMember, type Session } from "@avazal/schema/principal";
import { type Task, taskViewKey } from "@avazal/schema/tasks/tasks";
import { todoFieldIdOf } from "@avazal/schema/tasks/todo-fields";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { stored } from "./chat-errors";
import { answerForMember } from "./member-answer";
import { type ListPath, makeTodoLists } from "./todo-lists";

const fileQuery = (urlParams: {
  readonly kind: FileFilter;
  readonly query?: string | undefined;
  readonly sort: FileSort;
}) => ({
  kind: urlParams.kind,
  sort: urlParams.sort,
  ...(urlParams.query === undefined ? {} : { query: urlParams.query }),
});

const viewKey = (
  path: {
    readonly conversationId: ConversationId;
    readonly fileId: ExternalId;
  },
  urlParams: { readonly view?: string | undefined }
) =>
  taskViewKey(
    {
      _tag: "SlackList",
      conversationId: path.conversationId,
      fileId: path.fileId,
    },
    urlParams.view
  );

const TITLE_CONVERSATIONS = 4;

const untitledByConversation = (directory: CanvasDirectory) => {
  const groups = new Map<ConversationId, ExternalId[]>();
  for (const entry of directory.canvases) {
    if (entry.title === null) {
      groups.set(entry.conversationId, [
        ...(groups.get(entry.conversationId) ?? []),
        entry.fileId,
      ]);
    }
  }
  return [...groups];
};

const answer = answerForMember("ChatSurfacesApi");

export const ChatSurfacesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatSurfaces",
  (handlers) =>
    Effect.gen(function* () {
      const surfaces = yield* ChatSurfaces;
      const tabTitles = yield* ChatTabTitles;
      const comments = yield* TaskCommentsService;
      const views = yield* TaskViewStore;
      const lists = yield* makeTodoLists;
      const valuedTask =
        (member: Session, path: ListPath) =>
        (task: Task & { readonly sourceWorkspaceId?: string }) =>
          Effect.map(
            lists.valued(member, path, task.sourceWorkspaceId, [task]),
            ([valued]) => valued ?? task
          );

      const titled = (member: Session, directory: CanvasDirectory) =>
        Effect.map(
          Effect.forEach(
            untitledByConversation(directory),
            ([conversationId, fileIds]) =>
              tabTitles
                .titles(member, conversationId, fileIds)
                .pipe(Effect.orElseSucceed(() => ({}))),
            { concurrency: TITLE_CONVERSATIONS }
          ),
          (found): CanvasDirectory => {
            const titles = new Map(
              found.flatMap((record) => Object.entries(record))
            );
            return {
              canvases: directory.canvases.map((entry) =>
                entry.title === null
                  ? { ...entry, title: titles.get(entry.fileId) ?? null }
                  : entry
              ),
            };
          }
        );

      return handlers
        .handle("files", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.files(member, path.workspaceId, fileQuery(urlParams))
          ).pipe(stored("ChatSurfacesApi.files"), Effect.annotateLogs(path))
        )
        .handle("canvases", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            Effect.flatMap(
              surfaces.canvases(member, path.workspaceId),
              (directory) => titled(member, directory)
            )
          ).pipe(stored("ChatSurfacesApi.canvases"), Effect.annotateLogs(path))
        )
        .handle("huddles", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.huddles(member, path.workspaceId)
          ).pipe(stored("ChatSurfacesApi.huddles"), Effect.annotateLogs(path))
        )
        .handle("sent", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.sent(member, path.workspaceId)
          ).pipe(stored("ChatSurfacesApi.sent"), Effect.annotateLogs(path))
        )
        .handle("todos", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.todos(member, path.workspaceId)
          ).pipe(stored("ChatSurfacesApi.todos"), Effect.annotateLogs(path))
        )
        .handle("conversationFiles", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.conversationFiles(
              member,
              path.conversationId,
              fileQuery(urlParams)
            )
          ).pipe(
            stored("ChatSurfacesApi.conversationFiles"),
            Effect.annotateLogs(path)
          )
        )
        .handle("pins", ({ path }) =>
          answer("pins", path, (member) =>
            surfaces.pins(member, path.conversationId)
          )
        )
        .handle("bookmarks", ({ path }) =>
          answer("bookmarks", path, (member) =>
            surfaces.bookmarks(member, path.conversationId)
          )
        )
        .handle("addBookmark", ({ path, payload }) =>
          answer("addBookmark", path, (member) =>
            surfaces.addBookmark(member, path.conversationId, payload)
          )
        )
        .handle("editBookmark", ({ path, payload }) =>
          answer("editBookmark", path, (member) =>
            surfaces.editBookmark(
              member,
              path.conversationId,
              path.bookmarkId,
              payload
            )
          )
        )
        .handle("removeBookmark", ({ path }) =>
          answer("removeBookmark", path, (member) =>
            surfaces.removeBookmark(
              member,
              path.conversationId,
              path.bookmarkId
            )
          )
        )
        .handle("canvas", ({ path }) =>
          answer("canvas", path, (member) =>
            surfaces.canvas(member, path.conversationId, path.fileId)
          )
        )
        .handle("canvasComments", ({ path }) =>
          answer("canvasComments", path, (member) =>
            comments.canvasThreads(member, path.conversationId, path.fileId)
          )
        )
        .handle("startCanvasComment", ({ path, payload }) =>
          answer("startCanvasComment", path, (member) =>
            comments.startCanvasThread(
              member,
              path.conversationId,
              path.fileId,
              payload
            )
          )
        )
        .handle("createSurface", ({ path, payload }) =>
          answer("createSurface", path, (member) =>
            surfaces.createSurface(member, path.conversationId, payload)
          )
        )
        .handle("tabTitles", ({ path, urlParams }) =>
          answer("tabTitles", path, (member) =>
            tabTitles.titles(member, path.conversationId, urlParams.fileIds)
          )
        )
        .handle("tasks", ({ path }) =>
          answer("tasks", path, (member) =>
            Effect.flatMap(
              surfaces.tasks(member, path.conversationId, path.fileId),
              (source) => lists.merged(member, path, source)
            )
          )
        )
        .handle("createTask", ({ path, payload }) =>
          answer("createTask", path, (member) =>
            surfaces
              .createTask(member, path.conversationId, path.fileId, payload)
              .pipe(Effect.flatMap(valuedTask(member, path)))
          )
        )
        .handle("updateTask", ({ path, payload }) =>
          answer("updateTask", path, (member) => {
            const fieldId = todoFieldIdOf(payload.fieldId);
            return fieldId === undefined
              ? surfaces
                  .updateTask(
                    member,
                    path.conversationId,
                    path.fileId,
                    path.itemId,
                    payload
                  )
                  .pipe(Effect.flatMap(valuedTask(member, path)))
              : lists.writeValue(member, path, fieldId, payload.value);
          })
        )
        .handle("deleteTask", ({ path }) =>
          answer("deleteTask", path, (member) =>
            surfaces.deleteTask(
              member,
              path.conversationId,
              path.fileId,
              path.itemId
            )
          )
        )
        .handle("attachTaskFiles", ({ path, payload }) =>
          answer("attachTaskFiles", path, (member) =>
            surfaces
              .attachTaskFiles(
                member,
                path.conversationId,
                path.fileId,
                path.itemId,
                payload
              )
              .pipe(Effect.flatMap(valuedTask(member, path)))
          )
        )
        .handle("taskComments", ({ path, urlParams }) =>
          answer("taskComments", path, (member) =>
            comments.comments(
              member,
              path.conversationId,
              path.fileId,
              path.itemId,
              urlParams.cursor
            )
          )
        )
        .handle("taskCommentThread", ({ path, payload }) =>
          answer("taskCommentThread", path, (member) =>
            comments.thread(
              member,
              path.conversationId,
              path.fileId,
              path.itemId,
              payload
            )
          )
        )
        .handle("commentOnTask", ({ path, payload }) =>
          answer("commentOnTask", path, (member) =>
            comments.comment(
              member,
              path.conversationId,
              path.fileId,
              path.itemId,
              payload
            )
          )
        )
        .handle("taskView", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            views.get(member, viewKey(path, urlParams))
          ).pipe(
            Effect.withSpan("ChatSurfacesApi.taskView"),
            Effect.annotateLogs({ ...path, ...urlParams })
          )
        )
        .handle("saveTaskView", ({ path, urlParams, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            views.set(member, viewKey(path, urlParams), payload)
          ).pipe(
            Effect.withSpan("ChatSurfacesApi.saveTaskView"),
            Effect.annotateLogs({ ...path, ...urlParams })
          )
        );
    })
);
