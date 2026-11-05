import type { ChatChange } from "@avazal/chat/changes";
import type { ChatSession, TaskContent } from "@avazal/chat/chat-provider";
import { type ChatWriteError, Rejected } from "@avazal/chat/errors";
import { FeaturedWorkflow } from "@avazal/schema/chat-featured-workflows";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { FieldValue } from "@avazal/schema/tasks";
import { Chunk, Effect, Option, Schema, Stream } from "effect";
import { cursorPages } from "./cursor-pages";
import {
  addBookmarkParams,
  editBookmarkParams,
  toBookmark,
} from "./mapping/bookmarks";
import {
  canvasDownloadUrl,
  canvasMeta,
  isCanvas,
  isList,
  surfaceTitle,
} from "./mapping/canvas";
import { messageChanges } from "./mapping/from-history";
import { slackCell, toTask, toTaskField } from "./mapping/tasks";
import { Empty } from "./schemas/responses";
import {
  BookmarkResult,
  BookmarksList,
  ListItemResult,
  ListItems,
  PinsList,
  type SlackListColumn,
  type SlackListItem,
  SurfaceFileInfo,
} from "./schemas/surfaces";
import type { SlackMethod } from "./tiers";
import type { Params } from "./wire";

type Surface<A> = Effect.Effect<A, ChatWriteError>;

type Call = <A, I>(
  method: SlackMethod,
  params: Params,
  schema: Schema.Schema<A, I>
) => Surface<{ readonly result: A; readonly self: ExternalId }>;

export interface SurfaceDeps {
  readonly call: Call;
  readonly download: (url: string) => Surface<string>;
}

type SurfaceMethods = Required<
  Pick<
    ChatSession,
    | "featuredWorkflows"
    | "mutateFeaturedWorkflows"
    | "addBookmark"
    | "bookmarks"
    | "canvas"
    | "editBookmark"
    | "createTask"
    | "pins"
    | "removeBookmark"
    | "tasks"
    | "updateTask"
  >
>;

const ITEM_PAGE = 100;
const ITEM_PAGES = 10;

const NOT_A_CANVAS = new Rejected({ reason: "This file isn't a canvas" });
const NOT_A_LIST = new Rejected({ reason: "This file isn't a list" });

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
}: SurfaceDeps): SurfaceMethods => {
  const fileInfo = (fileId: ExternalId) =>
    Effect.map(
      call("files.info", { file: fileId }, SurfaceFileInfo),
      ({ result }) => result.file
    );

  const itemPages = (fileId: ExternalId) =>
    cursorPages((cursor) =>
      Effect.map(
        call(
          "slackLists.items.list",
          { list_id: fileId, limit: ITEM_PAGE, cursor },
          ListItems
        ),
        ({ result }) => result
      )
    );

  const listItems = (fileId: ExternalId): Surface<readonly SlackListItem[]> =>
    itemPages(fileId).pipe(
      Stream.take(ITEM_PAGES),
      Stream.mapConcat((page) => page.items),
      Stream.runCollect,
      Effect.map(Chunk.toReadonlyArray)
    );

  const findItem = (
    fileId: ExternalId,
    itemId: ExternalId
  ): Surface<Option.Option<SlackListItem>> =>
    itemPages(fileId).pipe(
      Stream.mapConcat((page) => page.items),
      Stream.find((item) => item.id === itemId),
      Stream.runHead
    );

  const listColumns = (fileId: ExternalId) =>
    Effect.flatMap(fileInfo(fileId), (file) =>
      isList(file)
        ? Effect.succeed({
            title: surfaceTitle(file),
            columns: file.list_metadata?.schema ?? [],
          })
        : Effect.fail(NOT_A_LIST)
    );

  const tasks = (fileId: ExternalId): Surface<TaskContent> =>
    Effect.gen(function* () {
      const { title, columns } = yield* listColumns(fileId);
      const items = yield* listItems(fileId);
      return {
        title,
        fields: columns.map(toTaskField),
        tasks: items.map((item) => toTask(columns, item)),
        capabilities: { create: true, comments: "native" },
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
    tasks,
    createTask: (fileId, create) =>
      Effect.gen(function* () {
        const { columns } = yield* listColumns(fileId);
        const cells = yield* cellsFor(columns, create.values);
        const { result } = yield* call(
          "slackLists.items.create",
          { list_id: fileId, initial_fields: JSON.stringify(cells) },
          ListItemResult
        );
        return toTask(columns, result.item);
      }),
    updateTask: (fileId, itemId, update) =>
      Effect.gen(function* () {
        const { columns } = yield* listColumns(fileId);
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
        const updated = yield* findItem(fileId, itemId);
        if (Option.isNone(updated)) {
          return yield* new Rejected({
            reason: "This item is no longer in the list",
          });
        }
        return toTask(columns, updated.value);
      }),
  };
};
