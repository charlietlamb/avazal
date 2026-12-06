import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { EventRow, eventColumns } from "../../store/event-columns";
import { openEvents } from "../../store/event-reader";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { visible } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";

const RECENT = 5;

export type StatedNames = ReadonlyMap<string, string>;

export const statedName = (data: unknown): string | undefined => {
  const name = (data as { actorName?: unknown } | undefined)?.actorName;
  return typeof name === "string" && name !== "" ? name : undefined;
};

export const statedNames = (
  db: LedgerReader,
  { orgId, asOfSeq }: WorkScope,
  actors: readonly string[]
) =>
  actors.length === 0
    ? Effect.succeed<StatedNames>(new Map())
    : select(
        db,
        EventRow,
        sql`select ${eventColumns(orgId, asOfSeq)}
          from unnest(${textArray(actors)}) as t(actor)
          cross join lateral (
            select e.* from ledger.events e
            where e.actor = t.actor and ${visible(orgId, asOfSeq)}
            order by e.occurred_at desc, e.id desc limit ${RECENT}
          ) e
          order by e.actor, e.occurred_at desc, e.id desc`
      ).pipe(
        Effect.flatMap((rows) => openEvents(rows, "concise")),
        Effect.map((opened) => {
          const names = new Map<string, string>();
          for (const { event, body } of opened) {
            const name = statedName(body.data);
            if (event.actor && name && !names.has(event.actor)) {
              names.set(event.actor, name);
            }
          }
          return names as StatedNames;
        })
      );
