import type { ChatChange } from "@avazal/chat/domain/changes";
import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import { FeaturedWorkflow } from "@avazal/schema/chat/featured-workflows";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { FieldValue } from "@avazal/schema/tasks/tasks";
import { checkboxOnly } from "@avazal/schema/tasks/todo-progress";
import { Effect, Option, Schema } from "effect";
import {
  addBookmarkParams,
  editBookmarkParams,
  toBookmark,
} from "../../mapping/conversations/bookmarks";
import {
  canvasDownloadUrl,
  canvasMeta,
  isCanvas,
} from "../../mapping/conversations/canvas";
import { messageChanges } from "../../mapping/history/from-history";
import { slackListSchema } from "../../mapping/lists/list-schema";
import { withCommentCounts } from "../../mapping/tasks/task-comments";
import { slackCell, toTask, toTaskField } from "../../mapping/tasks/tasks";
import { Empty } from "../../schemas/responses";
import {
  BookmarkResult,
  BookmarksList,
  ListItemResult,
  PinsList,
  type SlackListColumn,
} from "../../schemas/surfaces";
import type { SessionCall } from "../../transport/wire";
import { listCommentCounts } from "./slack-comment-counts";
import {
  type ListSchemas,
  makeListReads,
  newListSchemas,
} from "./slack-list-reads";
import { makeTaskFiles } from "./slack-task-files";

type Surface<A> = Effect.Effect<A, ChatWriteError>;

export interface SurfaceDeps {
  readonly call: SessionCall<ChatWriteError>;
  readonly download: (url: string) => Surface<string>;
  readonly listed: boolean;
  readonly listsWrite?: Surface<boolean>;
  readonly schemas?: ListSchemas;
}

type SurfaceMethods = Required<
  Pick<
    ChatSession,
    | "featuredWorkflows"
    | "mutateFeaturedWorkflows"
    | "addBookmark"
    | "bookmarks"
    | "canvas"
    | "createSurface"
    | "editBookmark"
    | "createTask"
    | "deleteTask"
    | "pins"
    | "removeBookmark"
    | "taskFields"
    | "taskForProgress"
    | "tasks"
    | "updateTask"
    | "attachTaskFiles"
  >
>;

const canEditList = (permission: {
  readonly access?: string | undefined;
  readonly editable?: boolean | undefined;
}) =>
  permission.editable === true &&
  (permission.access === "owner" ||
    permission.access === "write" ||
    permission.access === "edit");

const NOT_A_CANVAS = new Rejected({ reason: "This file isn't a canvas" });
const CanvasCreated = Schema.Struct({ canvas_id: Schema.String });
const ListCreated = Schema.Struct({ list_id: Schema.String });

const pinnedChanges = (
  conversationId: ExternalId,
  page: typeof PinsList.Type
): readonly ChatChange[] =>
  page.items.flatMap((item) =>
    item.message === undefined
      ? []
      : messageChanges(conversationId, {
          ...item.message,
          pinned_to: [conversationId],
        })
  );

export const makeSurfaces = ({
  call,
  download,
  listed,
  listsWrite = Effect.succeed(false),
  schemas = newListSchemas(),
}: SurfaceDeps): SurfaceMethods => {
  const commentCounts = listCommentCounts(call, listed);

  const { columnsFor, fileInfo, itemInfo, listContent, listPages } =
    makeListReads(call, schemas);

  const tasks = (fileId: ExternalId): Surface<TaskContent> =>
    Effect.gen(function* () {
      const [
        { title, owner, columns, views, defaultView, items, permission },
        counts,
      ] = yield* Effect.all([listContent(fileId), commentCounts(fileId)], {
        concurrency: 2,
      });
      const fields = columns.map(toTaskField);
      const representative = items.open[0] ?? items.archived[0];
      const progressEditable =
        checkboxOnly(fields) &&
        (yield* listsWrite.pipe(Effect.orElseSucceed(() => false))) &&
        (canEditList(permission) ||
          (representative !== undefined &&
            (yield* itemInfo(fileId, ExternalId.make(representative.id)).pipe(
              Effect.map((read) => canEditList(read.permission)),
              Effect.orElseSucceed(() => false)
            ))));
      return {
        title,
        ...(progressEditable ? { progressEditable } : {}),
        ...(owner === undefined ? {} : { owner }),
        fields,
        tasks: withCommentCounts(
          [
            ...items.open.map((item) => toTask(columns, item)),
            ...items.archived.map((item) => ({
              ...toTask(columns, item),
              archived: true,
            })),
          ],
          counts
        ),
        capabilities: { create: true, comments: "native" },
        views,
        defaultView,
      };
    });

  const cellsFor = (
    columns: readonly SlackListColumn[],
    values: Readonly<Record<string, FieldValue>>
  ) =>
    Effect.forEach(Object.entries(values), ([fieldId, value]) => {
      const plan = slackCell(
        columns.find((column) => column.id === fieldId),
        value
      );
      return plan._tag === "Refused"
        ? Effect.fail(new Rejected({ reason: plan.reason }))
        : Effect.succeed(plan.cell);
    });

  const updateTask: SurfaceMethods["updateTask"] = (fileId, itemId, update) =>
    Effect.gen(function* () {
      const columns = yield* columnsFor(fileId, [update.fieldId]);
      const cells = yield* cellsFor(columns, {
        [update.fieldId]: update.value,
      });
      yield* call(
        "slackLists.items.update",
        {
          list_id: fileId,
          cells: JSON.stringify(
            cells.map((cell) => ({ ...cell, row_id: itemId }))
          ),
        },
        Empty
      );
      const updated = yield* itemInfo(fileId, itemId).pipe(
        Effect.mapError(
          () =>
            new Rejected({
              reason: "Slack updated the item but it could not be read back",
              outcome: "delivered",
            })
        )
      );
      return toTask(updated.columns, updated.item);
    });

  return {
    featuredWorkflows: (conversationId) =>
      Effect.flatMap(
        call(
          "workflows.featured.list",
          { channel_ids: conversationId },
          Schema.Struct({
            featured_workflows: Schema.Array(
              Schema.Struct({
                channel_id: Schema.String,
                triggers: Schema.Array(FeaturedWorkflow),
              })
            ),
          })
        ),
        ({ result }) => {
          const channel = result.featured_workflows.find(
            (entry) => entry.channel_id === conversationId
          );
          return channel
            ? Effect.succeed(channel.triggers)
            : Effect.fail(
                new Rejected({
                  reason:
                    "Slack did not return this channel's featured workflows",
                })
              );
        }
      ),
    mutateFeaturedWorkflows: (conversationId, command) =>
      call(
        (
          {
            Add: "workflows.featured.add",
            Remove: "workflows.featured.remove",
            Set: "workflows.featured.set",
          } as const
        )[command._tag],
        {
          channel_id: conversationId,
          trigger_ids: JSON.stringify(command.triggerIds),
        },
        Empty
      ).pipe(Effect.asVoid),
    bookmarks: (conversationId) =>
      Effect.map(
        call("bookmarks.list", { channel_id: conversationId }, BookmarksList),
        ({ result }) => result.bookmarks.map(toBookmark)
      ),
    addBookmark: (conversationId, request) =>
      Effect.map(
        call(
          "bookmarks.add",
          addBookmarkParams(conversationId, request),
          BookmarkResult
        ),
        ({ result }) => toBookmark(result.bookmark)
      ),
    editBookmark: (conversationId, bookmarkId, patch) =>
      Effect.map(
        call(
          "bookmarks.edit",
          editBookmarkParams(conversationId, bookmarkId, patch),
          BookmarkResult
        ),
        ({ result }) => toBookmark(result.bookmark)
      ),
    removeBookmark: (conversationId, bookmarkId) =>
      call(
        "bookmarks.remove",
        { channel_id: conversationId, bookmark_id: bookmarkId },
        Empty
      ).pipe(Effect.asVoid),
    pins: (conversationId) =>
      Effect.map(
        call("pins.list", { channel: conversationId }, PinsList),
        ({ result }) => ({
          changes: pinnedChanges(conversationId, result),
          next: Option.none(),
        })
      ),
    canvas: (fileId) =>
      Effect.gen(function* () {
        const file = yield* fileInfo(fileId);
        const url = canvasDownloadUrl(file);
        if (!isCanvas(file) || url === undefined) {
          return yield* NOT_A_CANVAS;
        }
        return { ...canvasMeta(file), html: yield* download(url) };
      }),
    createSurface: (conversationId, request) =>
      request._tag === "Canvas"
        ? Effect.map(
            call(
              "canvases.create",
              { title: request.title, channel_id: conversationId },
              CanvasCreated
            ),
            ({ result }) => ExternalId.make(result.canvas_id)
          )
        : Effect.gen(function* () {
            const { result } = yield* call(
              "slackLists.create",
              {
                name: request.title,
                schema: JSON.stringify(slackListSchema(request.fields)),
              },
              ListCreated
            );
            yield* call(
              "slackLists.access.set",
              {
                list_id: result.list_id,
                access_level: "write",
                channel_ids: JSON.stringify([conversationId]),
              },
              Empty
            );
            return ExternalId.make(result.list_id);
          }),
    taskFields: (fileId) =>
      Effect.map(columnsFor(fileId, []), (columns) => columns.map(toTaskField)),
    tasks,
    taskForProgress: (fileId, itemId) =>
      Effect.gen(function* () {
        if (!(yield* listsWrite)) {
          return yield* new Rejected({
            reason: "Reconnect Slack to grant lists:write",
          });
        }
        const { columns, item, permission, currentSchema } = yield* itemInfo(
          fileId,
          itemId
        );
        if (!(canEditList(permission) && currentSchema) || item.id !== itemId) {
          return yield* new Rejected({
            reason: "Slack did not confirm edit access to this item",
          });
        }
        const active = (yield* listPages(fileId, false)).find(
          ({ id }) => id === itemId
        );
        if (active === undefined) {
          return yield* new Rejected({
            reason: "This Todo is archived or no longer in this list",
          });
        }
        const task = toTask(columns, item);
        if (
          task.updatedAt?.getTime() !==
          toTask(columns, active).updatedAt?.getTime()
        ) {
          return yield* new Rejected({
            reason: "This Todo changed; read it again before setting progress",
          });
        }
        return { fields: columns.map(toTaskField), task };
      }).pipe(Effect.withSpan("SlackSurfaces.taskForProgress")),
    createTask: (fileId, create) =>
      Effect.gen(function* () {
        const columns = yield* columnsFor(fileId, Object.keys(create.values));
        const cells = yield* cellsFor(columns, create.values);
        const { result } = yield* call(
          "slackLists.items.create",
          { list_id: fileId, initial_fields: JSON.stringify(cells) },
          ListItemResult
        );
        return toTask(columns, result.item);
      }),
    deleteTask: (fileId, itemId) =>
      Effect.asVoid(
        call("slackLists.items.delete", { list_id: fileId, id: itemId }, Empty)
      ),
    updateTask,
    ...makeTaskFiles({ call, itemInfo, updateTask }),
  };
};
