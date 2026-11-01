import type { ChatChange } from "@avazal/chat/changes";
import type { ChatSession, ListContent } from "@avazal/chat/chat-provider";
import { type ChatWriteError, Rejected } from "@avazal/chat/errors";
import { FeaturedWorkflow } from "@avazal/schema/chat-featured-workflows";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { Effect, Option, Schema } from "effect";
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
  knownTitle,
  surfaceTitle,
} from "./mapping/canvas";
import { messageChanges } from "./mapping/from-history";
import { listCellParams, toListColumn, toListItem } from "./mapping/lists";
import { Empty } from "./schemas/responses";
import {
  BookmarkResult,
  BookmarksList,
  ListItems,
  PinsList,
  type SlackListItem,
  SurfaceFileInfo,
} from "./schemas/surfaces";
import type { SlackMethod } from "./tiers";
import { nextCursor, type Params } from "./wire";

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
    | "fileTitle"
    | "list"
    | "pins"
    | "removeBookmark"
    | "updateListItem"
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

  const listItems = (fileId: ExternalId) => {
    const step = (
      cursor: string | undefined,
      collected: readonly SlackListItem[],
      pages: number
    ): Surface<readonly SlackListItem[]> =>
      Effect.flatMap(
        call(
          "slackLists.items.list",
          { list_id: fileId, limit: ITEM_PAGE, cursor },
          ListItems
        ),
        ({ result }) => {
          const all = [...collected, ...result.items];
          const next = nextCursor(result);
          return Option.isSome(next) && pages + 1 < ITEM_PAGES
            ? step(next.value, all, pages + 1)
            : Effect.succeed(all);
        }
      );
    return step(undefined, [], 0);
  };

  const listColumns = (fileId: ExternalId) =>
    Effect.flatMap(fileInfo(fileId), (file) =>
      isList(file)
        ? Effect.succeed({
            title: surfaceTitle(file),
            columns: (file.list_metadata?.schema ?? []).map(toListColumn),
          })
        : Effect.fail(NOT_A_LIST)
    );

  const list = (fileId: ExternalId): Surface<ListContent> =>
    Effect.gen(function* () {
      const { title, columns } = yield* listColumns(fileId);
      const items = yield* listItems(fileId);
      return {
        title,
        columns,
        items: items.map((item) => toListItem(columns, item)),
      };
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
    fileTitle: (fileId) => Effect.map(fileInfo(fileId), knownTitle),
    list,
    updateListItem: (fileId, itemId, update) =>
      Effect.gen(function* () {
        const { columns } = yield* listColumns(fileId);
        const plan = listCellParams(
          columns.find((column) => column.id === update.columnId),
          itemId,
          update.cell
        );
        if (plan._tag === "Refused") {
          return yield* new Rejected({ reason: plan.reason });
        }
        yield* call(
          "slackLists.items.update",
          { list_id: fileId, cells: JSON.stringify([plan.cell]) },
          Empty
        );
        const items = yield* listItems(fileId);
        const updated = items.find((item) => item.id === itemId);
        if (updated === undefined) {
          return yield* new Rejected({
            reason: "This item is no longer in the list",
          });
        }
        return toListItem(columns, updated);
      }),
  };
};
