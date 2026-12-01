import { chatEvent, chatWorkspace } from "@avazal/db/schema";
import { and, eq, gt, inArray, lte, sql } from "drizzle-orm";
import { Array as Arr, Effect } from "effect";
import { type PlaceStore, traced } from "./place-store";
import type { SharedPlace } from "./place-types";

export const makePlaceEvents = ({ db }: PlaceStore) => {
  const eventHead = (place: SharedPlace) =>
    traced("eventHead")(() =>
      db
        .select({ seq: chatWorkspace.eventSeq })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.id, place.workspaceId))
    ).pipe(Effect.map(([head]) => head?.seq ?? 0));

  const fileChanged = (place: SharedPlace, after: number, through: number) =>
    traced("fileChanged")(() =>
      db
        .select({ seq: chatEvent.seq })
        .from(chatEvent)
        .where(
          and(
            eq(chatEvent.workspaceId, place.workspaceId),
            gt(chatEvent.seq, after),
            lte(chatEvent.seq, through),
            inArray(chatEvent.type, ["file.changed", "task.changed"]),
            sql`${chatEvent.payload}->>'fileId' = ${place.fileId}`
          )
        )
        .limit(1)
    ).pipe(Effect.map(Arr.isNonEmptyReadonlyArray));

  return { eventHead, fileChanged };
};
