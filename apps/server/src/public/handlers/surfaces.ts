import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type {
  AssignedTodo,
  CanvasEntry,
  DirectoryKind,
} from "@avazal/schema/chat/surfaces";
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
import { Array as Arr, Effect, Order } from "effect";
import { delegate } from "../delegate";
import { withMarkdown } from "../message-context";
import { paginate, timeOf } from "../page";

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

const oldestFirst = Order.mapInput(
  Order.Date,
  (message: { readonly sentAt: Date }) => message.sentAt
);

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
  comments:
    comments === null
      ? null
      : Arr.sort(comments.messages, oldestFirst).map(
          withMarkdown([...list.members, ...comments.members])
        ),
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
);

export const PublicTodosLive = HttpApiBuilder.group(
  PublicApi,
  "todos",
  (handlers) =>
    handlers.handle("mine", ({ payload }) =>
      paginate(
        "todos.mine",
        payload,
        {
          key: (todo: AssignedTodo) => [
            timeOf(todo.updatedAt),
            todo.fileId,
            todo.itemId,
          ],
          order: ["desc", "asc", "asc"],
        },
        (api) =>
          api.chatSurfaces
            .todos({ path: { workspaceId: payload.workspaceId } })
            .pipe(
              Effect.map(({ todos }) =>
                payload.includeDone === true
                  ? todos
                  : todos.filter((todo) => !todo.done)
              )
            )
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
);
