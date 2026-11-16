import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Chunk, Effect, type Option, Stream } from "effect";
import { isList, surfaceTitle } from "../../mapping/conversations/canvas";
import { toListViews } from "../../mapping/lists/list-views";
import {
  ListItems,
  type SlackListItem,
  SurfaceFileInfo,
} from "../../schemas/surfaces";
import { cursorPages } from "../../transport/cursor-pages";
import type { SessionCall } from "../../transport/wire";

type Surface<A> = Effect.Effect<A, ChatWriteError>;

const ITEM_PAGE = 100;
const ITEM_PAGES = 10;

const NOT_A_LIST = new Rejected({ reason: "This file isn't a list" });

export const makeListReads = (call: SessionCall<ChatWriteError>) => {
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
            ...toListViews(
              file.list_metadata,
              file.list_metadata?.schema ?? []
            ),
          })
        : Effect.fail(NOT_A_LIST)
    );

  const listContent = (fileId: ExternalId) =>
    Effect.gen(function* () {
      const [list, items] = yield* Effect.all(
        [listColumns(fileId), Effect.either(listItems(fileId))],
        { concurrency: 2 }
      );
      return { ...list, items: yield* items };
    });

  return { fileInfo, findItem, listColumns, listContent };
};
