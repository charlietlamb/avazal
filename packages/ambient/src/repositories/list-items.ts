import { TaskRows } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatConversation, chatTaskRow } from "@avazal/db/schema";
import {
  type ItemList,
  itemListOf,
} from "@avazal/schema/ambient/triggers/item-list";
import { and, desc, eq } from "drizzle-orm";
import { Cache, Context, Data, Duration, Effect, Layer, Option } from "effect";
import type { ListItem } from "../domain/triggers/item-match";

class WatchedList extends Data.Class<{
  readonly list: string;
  readonly organizationId: string;
}> {}

export interface ListItemsShape {
  readonly of: (
    organizationId: string,
    list: string
  ) => Effect.Effect<readonly ListItem[]>;
}

export class ListItems extends Context.Tag("@avazal/ambient/ListItems")<
  ListItems,
  ListItemsShape
>() {}

const ITEMS_TTL = Duration.seconds(30);
const RECENT_DONE = 50;

export const ListItemsLive = Layer.effect(
  ListItems,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const select = (organizationId: string, ref: ItemList, done: boolean) =>
      db
        .select({
          workspaceId: chatTaskRow.workspaceId,
          fileId: chatTaskRow.fileId,
          itemId: chatTaskRow.itemId,
          title: chatTaskRow.title,
          done: chatTaskRow.done,
          updatedAt: chatTaskRow.updatedAt,
        })
        .from(chatTaskRow)
        .innerJoin(
          chatConversation,
          eq(chatConversation.workspaceId, chatTaskRow.workspaceId)
        )
        .where(
          and(
            eq(chatConversation.organizationId, organizationId),
            eq(chatConversation.id, ref.conversationId),
            eq(chatTaskRow.fileId, ref.listId),
            eq(chatTaskRow.done, done)
          )
        );

    const rowsOf = (organizationId: string, ref: ItemList) =>
      Effect.promise(() =>
        Promise.all([
          select(organizationId, ref, false),
          select(organizationId, ref, true)
            .orderBy(desc(chatTaskRow.updatedAt))
            .limit(RECENT_DONE),
        ])
      ).pipe(
        Effect.flatMap((found) => sealed.open(TaskRows, found.flat())),
        Effect.map((rows) =>
          rows.map(
            (row): ListItem => ({
              ...ref,
              itemId: row.itemId,
              title: row.title,
              done: row.done,
              updatedAt: row.updatedAt,
            })
          )
        )
      );

    const items = yield* Cache.make({
      capacity: 1000,
      timeToLive: ITEMS_TTL,
      lookup: ({ list, organizationId }: WatchedList) =>
        Option.match(itemListOf(list), {
          onNone: () => Effect.succeed<readonly ListItem[]>([]),
          onSome: (ref) => rowsOf(organizationId, ref),
        }),
    });

    return ListItems.of({
      of: (organizationId, list) =>
        items
          .get(new WatchedList({ list, organizationId }))
          .pipe(Effect.withSpan("ListItems.of"), Effect.annotateLogs({ list })),
    });
  })
);
