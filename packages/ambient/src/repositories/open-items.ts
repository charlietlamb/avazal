import { TaskRows } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatConversation, chatTaskRow } from "@avazal/db/schema";
import {
  type ItemList,
  itemListOf,
} from "@avazal/schema/ambient/triggers/item-list";
import { and, eq } from "drizzle-orm";
import { Cache, Context, Data, Duration, Effect, Layer, Option } from "effect";
import type { OpenItem } from "../domain/triggers/item-match";

class WatchedList extends Data.Class<{
  readonly list: string;
  readonly organizationId: string;
}> {}

export interface OpenItemsShape {
  readonly of: (
    organizationId: string,
    list: string
  ) => Effect.Effect<readonly OpenItem[]>;
}

export class OpenItems extends Context.Tag("@avazal/ambient/OpenItems")<
  OpenItems,
  OpenItemsShape
>() {}

const ITEMS_TTL = Duration.seconds(30);

export const OpenItemsLive = Layer.effect(
  OpenItems,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const rowsOf = (organizationId: string, ref: ItemList) =>
      Effect.promise(() =>
        db
          .select({
            workspaceId: chatTaskRow.workspaceId,
            fileId: chatTaskRow.fileId,
            itemId: chatTaskRow.itemId,
            title: chatTaskRow.title,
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
              eq(chatTaskRow.done, false)
            )
          )
      ).pipe(
        Effect.flatMap((rows) => sealed.open(TaskRows, rows)),
        Effect.map((rows) =>
          rows.map(
            (row): OpenItem => ({
              ...ref,
              itemId: row.itemId,
              title: row.title,
            })
          )
        )
      );

    const items = yield* Cache.make({
      capacity: 1000,
      timeToLive: ITEMS_TTL,
      lookup: ({ list, organizationId }: WatchedList) =>
        Option.match(itemListOf(list), {
          onNone: () => Effect.succeed<readonly OpenItem[]>([]),
          onSome: (ref) => rowsOf(organizationId, ref),
        }),
    });

    return OpenItems.of({
      of: (organizationId, list) =>
        items
          .get(new WatchedList({ list, organizationId }))
          .pipe(Effect.withSpan("OpenItems.of"), Effect.annotateLogs({ list })),
    });
  })
);
