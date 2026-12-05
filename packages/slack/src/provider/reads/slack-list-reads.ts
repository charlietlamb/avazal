import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Chunk, Effect, Ref, Stream } from "effect";
import { isList, surfaceTitle } from "../../mapping/conversations/canvas";
import { toListViews } from "../../mapping/lists/list-views";
import {
  ListItemInfo,
  ListItems,
  type SlackListColumn,
  type SlackListItem,
  SurfaceFileInfo,
} from "../../schemas/surfaces";
import { cursorPages } from "../../transport/cursor-pages";
import type { SessionCall } from "../../transport/wire";

type Surface<A> = Effect.Effect<A, ChatWriteError>;

export type ListSchemas = Ref.Ref<
  ReadonlyMap<string, readonly SlackListColumn[]>
>;

export const newListSchemas = (): ListSchemas =>
  Ref.unsafeMake<ReadonlyMap<string, readonly SlackListColumn[]>>(new Map());

const LIST_ROW_LIMIT = 5000;
const SCHEMA_CAPACITY = 500;

const NOT_A_LIST = new Rejected({ reason: "This file isn't a list" });

export const makeListReads = (
  call: SessionCall<ChatWriteError>,
  schemas: ListSchemas
) => {
  const remember = (fileId: ExternalId, columns: readonly SlackListColumn[]) =>
    Ref.update(schemas, (all) =>
      new Map(all.size >= SCHEMA_CAPACITY ? [] : all).set(fileId, columns)
    );

  const fileInfo = (fileId: ExternalId) =>
    Effect.map(
      call("files.info", { file: fileId }, SurfaceFileInfo),
      ({ result }) => result.file
    );

  const itemPages = (fileId: ExternalId, archived: boolean) =>
    cursorPages((cursor) =>
      Effect.map(
        call(
          "slackLists.items.list",
          { list_id: fileId, limit: LIST_ROW_LIMIT, cursor, archived },
          ListItems
        ),
        ({ result }) => result
      )
    );

  const listPages = (
    fileId: ExternalId,
    archived: boolean
  ): Surface<readonly SlackListItem[]> =>
    itemPages(fileId, archived).pipe(
      Stream.mapConcat((page) => page.items),
      Stream.runCollect,
      Effect.map(Chunk.toReadonlyArray)
    );

  const listItems = (fileId: ExternalId) =>
    Effect.map(
      Effect.all([listPages(fileId, false), listPages(fileId, true)], {
        concurrency: 2,
      }),
      ([open, archived]) => ({ open, archived })
    );

  const listColumns = (fileId: ExternalId) =>
    Effect.flatMap(fileInfo(fileId), (file) =>
      isList(file)
        ? Effect.as(remember(fileId, file.list_metadata?.schema ?? []), {
            title: surfaceTitle(file),
            owner: file.user,
            permission: file,
            columns: file.list_metadata?.schema ?? [],
            ...toListViews(
              file.list_metadata,
              file.list_metadata?.schema ?? []
            ),
          })
        : Effect.fail(NOT_A_LIST)
    );

  const columnsFor = (fileId: ExternalId, fieldIds: readonly string[]) =>
    Effect.flatMap(Ref.get(schemas), (all) => {
      const known = all.get(fileId);
      return known !== undefined &&
        fieldIds.every((id) => known.some((column) => column.id === id))
        ? Effect.succeed(known)
        : Effect.map(listColumns(fileId), ({ columns }) => columns);
    });

  const itemInfo = (fileId: ExternalId, itemId: ExternalId) =>
    Effect.flatMap(
      call(
        "slackLists.items.info",
        { list_id: fileId, id: itemId },
        ListItemInfo
      ),
      ({ result }) => {
        const columns = result.list.list_metadata?.schema;
        return columns === undefined
          ? Effect.map(columnsFor(fileId, []), (known) => ({
              columns: known,
              item: result.record,
              permission: result.list,
              currentSchema: false,
            }))
          : Effect.as(remember(fileId, columns), {
              columns,
              item: result.record,
              permission: result.list,
              currentSchema: true,
            });
      }
    );

  const listContent = (fileId: ExternalId) =>
    Effect.gen(function* () {
      const [list, items] = yield* Effect.all(
        [listColumns(fileId), Effect.either(listItems(fileId))],
        { concurrency: 2 }
      );
      return { ...list, items: yield* items };
    });

  return { columnsFor, fileInfo, itemInfo, listContent, listPages };
};
