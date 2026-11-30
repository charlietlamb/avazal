import { TaskViewStore } from "@avazal/chat/repositories/surfaces/task-views";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { ChatTabTitles } from "@avazal/chat-sync/services/surfaces/chat-tab-titles";
import { TaskCommentsService } from "@avazal/chat-sync/services/tasks/task-comments";
import { Database } from "@avazal/db/client";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  CanvasDirectory,
  FileFilter,
  FileSort,
} from "@avazal/schema/chat/surfaces";
import { CurrentMember, type Session } from "@avazal/schema/principal";
import { type Task, taskViewKey } from "@avazal/schema/tasks/tasks";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { workItemsStore } from "../work-items-store";
import { answered, stored } from "./chat-errors";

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

export const ChatSurfacesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatSurfaces",
  (handlers) =>
    Effect.gen(function* () {
      const surfaces = yield* ChatSurfaces;
      const tabTitles = yield* ChatTabTitles;
      const comments = yield* TaskCommentsService;
      const views = yield* TaskViewStore;
      const workItems = workItemsStore(yield* Database);
      const attachWork = (
        member: Session,
        sourceListId: ExternalId,
        sourceWorkspaceId: string | undefined,
        tasks: readonly Task[]
      ) =>
        sourceWorkspaceId === undefined
          ? Effect.succeed(tasks)
          : workItems.attach(
              {
                organizationId: member.organizationId,
                sourceListId,
                sourceWorkspaceId,
              },
              tasks
            );
      const attachWorkToTask =
        (member: Session, fileId: ExternalId) =>
        (task: Task & { readonly sourceWorkspaceId?: string }) =>
          Effect.map(
            attachWork(member, fileId, task.sourceWorkspaceId, [task]),
            ([attached]) => attached ?? task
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
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.pins(member, path.conversationId)
          ).pipe(answered("ChatSurfacesApi.pins"), Effect.annotateLogs(path))
        )
        .handle("bookmarks", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.bookmarks(member, path.conversationId)
          ).pipe(
            answered("ChatSurfacesApi.bookmarks"),
            Effect.annotateLogs(path)
          )
        )
        .handle("addBookmark", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.addBookmark(member, path.conversationId, payload)
          ).pipe(
            answered("ChatSurfacesApi.addBookmark"),
            Effect.annotateLogs(path)
          )
        )
        .handle("editBookmark", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.editBookmark(
              member,
              path.conversationId,
              path.bookmarkId,
              payload
            )
          ).pipe(
            answered("ChatSurfacesApi.editBookmark"),
            Effect.annotateLogs(path)
          )
        )
        .handle("removeBookmark", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.removeBookmark(
              member,
              path.conversationId,
              path.bookmarkId
            )
          ).pipe(
            answered("ChatSurfacesApi.removeBookmark"),
            Effect.annotateLogs(path)
          )
        )
        .handle("canvas", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.canvas(member, path.conversationId, path.fileId)
          ).pipe(answered("ChatSurfacesApi.canvas"), Effect.annotateLogs(path))
        )
        .handle("canvasComments", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            comments.canvasThreads(member, path.conversationId, path.fileId)
          ).pipe(
            answered("ChatSurfacesApi.canvasComments"),
            Effect.annotateLogs(path)
          )
        )
        .handle("startCanvasComment", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            comments.startCanvasThread(
              member,
              path.conversationId,
              path.fileId,
              payload
            )
          ).pipe(
            answered("ChatSurfacesApi.startCanvasComment"),
            Effect.annotateLogs(path)
          )
        )
        .handle("createSurface", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.createSurface(member, path.conversationId, payload)
          ).pipe(
            answered("ChatSurfacesApi.createSurface"),
            Effect.annotateLogs(path)
          )
        )
        .handle("tabTitles", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            tabTitles.titles(member, path.conversationId, urlParams.fileIds)
          ).pipe(
            answered("ChatSurfacesApi.tabTitles"),
            Effect.annotateLogs(path)
          )
        )
        .handle("tasks", ({ path }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const source = yield* surfaces.tasks(
              member,
              path.conversationId,
              path.fileId
            );
            const tasks = yield* attachWork(
              member,
              path.fileId,
              source.sourceWorkspaceId,
              source.tasks
            );
            return { ...source, tasks };
          }).pipe(answered("ChatSurfacesApi.tasks"), Effect.annotateLogs(path))
        )
        .handle("createTask", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces
              .createTask(member, path.conversationId, path.fileId, payload)
              .pipe(Effect.flatMap(attachWorkToTask(member, path.fileId)))
          ).pipe(
            answered("ChatSurfacesApi.createTask"),
            Effect.annotateLogs(path)
          )
        )
        .handle("updateTask", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces
              .updateTask(
                member,
                path.conversationId,
                path.fileId,
                path.itemId,
                payload
              )
              .pipe(Effect.flatMap(attachWorkToTask(member, path.fileId)))
          ).pipe(
            answered("ChatSurfacesApi.updateTask"),
            Effect.annotateLogs(path)
          )
        )
        .handle("deleteTask", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces.deleteTask(
              member,
              path.conversationId,
              path.fileId,
              path.itemId
            )
          ).pipe(
            answered("ChatSurfacesApi.deleteTask"),
            Effect.annotateLogs(path)
          )
        )
        .handle("attachTaskFiles", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            surfaces
              .attachTaskFiles(
                member,
                path.conversationId,
                path.fileId,
                path.itemId,
                payload
              )
              .pipe(Effect.flatMap(attachWorkToTask(member, path.fileId)))
          ).pipe(
            answered("ChatSurfacesApi.attachTaskFiles"),
            Effect.annotateLogs(path)
          )
        )
        .handle("taskComments", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            comments.comments(
              member,
              path.conversationId,
              path.fileId,
              path.itemId,
              urlParams.cursor
            )
          ).pipe(
            answered("ChatSurfacesApi.taskComments"),
            Effect.annotateLogs(path)
          )
        )
        .handle("taskCommentThread", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            comments.thread(
              member,
              path.conversationId,
              path.fileId,
              path.itemId,
              payload
            )
          ).pipe(
            answered("ChatSurfacesApi.taskCommentThread"),
            Effect.annotateLogs(path)
          )
        )
        .handle("commentOnTask", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            comments.comment(
              member,
              path.conversationId,
              path.fileId,
              path.itemId,
              payload
            )
          ).pipe(
            answered("ChatSurfacesApi.commentOnTask"),
            Effect.annotateLogs(path)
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
