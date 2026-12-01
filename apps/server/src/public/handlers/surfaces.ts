import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { CanvasEntry, DirectoryKind } from "@avazal/schema/chat/surfaces";
import type { PageRequest } from "@avazal/schema/public/page";
import { PublicApi } from "@avazal/schema/public/public-api";
import type { ListItem } from "@avazal/schema/public/surfaces";
import type { TaskComments } from "@avazal/schema/tasks/comments";
import type { Task, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerResponse,
} from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import { commentMessages, commentPage } from "../list-comments";
import { contentOf } from "../message-context";
import { paginate } from "../page";

type DirectoryRequest = PageRequest & {
  readonly conversationId?: ConversationId;
  readonly workspaceId: ChatWorkspaceId;
};

const directory = (kind: DirectoryKind, payload: DirectoryRequest) =>
  paginate(
    `${kind}.list`,
    payload,
    {
      key: (entry: CanvasEntry) => [entry.title ?? "", entry.fileId],
      order: ["asc", "asc"],
    },
    (api) =>
      api.chatSurfaces
        .canvases({ path: { workspaceId: payload.workspaceId } })
        .pipe(
          Effect.map(({ canvases }) =>
            canvases.filter(
              (entry) =>
                entry.kind === kind &&
                (payload.conversationId === undefined ||
                  entry.conversationId === payload.conversationId)
            )
          )
        )
  );

const readsComments = (list: TaskSource, item: Task) =>
  list.capabilities.comments === "native" && item.comments !== 0;

const listItem = (
  list: TaskSource,
  item: Task,
  comments: TaskComments | null
): ListItem => ({
  list: {
    ref: list.ref,
    title: list.title,
    fields: list.fields,
    link: list.link,
  },
  item,
  members: list.members,
  comments: comments === null ? null : commentMessages(list.members, comments),
});

export const PublicListsLive = HttpApiBuilder.group(
  PublicApi,
  "lists",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) => directory("list", payload))
      .handle("get", ({ payload }) =>
        delegate((api) => api.chatSurfaces.tasks({ path: payload }))
      )
      .handle("item", ({ payload: { itemId, ...path } }) =>
        Effect.gen(function* () {
          const read = yield* delegate((api) =>
            Effect.gen(function* () {
              const list = yield* api.chatSurfaces.tasks({ path });
              const item = list.tasks.find((task) => task.id === itemId);
              const comments =
                item === undefined || !readsComments(list, item)
                  ? null
                  : yield* api.chatSurfaces
                      .taskComments({
                        path: { ...path, itemId },
                        urlParams: {},
                      })
                      .pipe(
                        Effect.catchAll(() =>
                          Effect.logWarning(
                            "Public list item comments unavailable"
                          ).pipe(Effect.as(null))
                        )
                      );
              return { list, item, comments };
            })
          );
          if (HttpServerResponse.isServerResponse(read)) {
            return read;
          }
          if (read.item === undefined) {
            return yield* new HttpApiError.NotFound();
          }
          return listItem(read.list, read.item, read.comments);
        }).pipe(Effect.annotateLogs({ ...path, itemId }))
      )
      .handle("create", ({ payload: { conversationId, ...list } }) =>
        delegate((api) =>
          api.chatSurfaces.createSurface({
            path: { conversationId },
            payload: { _tag: "List", ...list },
          })
        )
      )
);

export const PublicCanvasesLive = HttpApiBuilder.group(
  PublicApi,
  "canvases",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) => directory("canvas", payload))
      .handle("get", ({ payload }) =>
        delegate((api) => api.documents.connectSlack({ payload }))
      )
      .handle("create", ({ payload: { conversationId, title } }) =>
        delegate((api) =>
          api.chatSurfaces.createSurface({
            path: { conversationId },
            payload: { _tag: "Canvas", title },
          })
        )
      )
      .handle("comments", ({ payload }) =>
        delegate((api) => api.chatSurfaces.canvasComments({ path: payload }))
      )
      .handle("thread", ({ payload: { threadId, ...request } }) =>
        commentPage("canvases.thread", { ...request, itemId: threadId })
      )
      .handle(
        "comment",
        ({ payload: { text, content, block, conversationId, fileId } }) =>
          delegate((api) =>
            api.chatSurfaces.startCanvasComment({
              path: { conversationId, fileId },
              payload: { block, content: contentOf({ text, content }) },
            })
          )
      )
      .handle(
        "reply",
        ({ payload: { text, content, threadId, conversationId, fileId } }) =>
          delegate((api) =>
            api.chatSurfaces.commentOnTask({
              path: { conversationId, fileId, itemId: threadId },
              payload: { content: contentOf({ text, content }) },
            })
          )
      )
);
