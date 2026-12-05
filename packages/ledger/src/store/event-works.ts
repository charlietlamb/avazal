import { Array as Arr, Effect, Schema } from "effect";
import { EventWorks } from "../schema/work";
import { eventWorkRows } from "./event-works-repository";
import type { LedgerDb } from "./ledger-db";
import { headlineOf } from "./work-headline";
import type { WorkScope } from "./work-repository";

const decodeWorks = Schema.decodeUnknown(EventWorks);

export const makeEventWorks =
  (db: LedgerDb) =>
  (scope: WorkScope, events: ReadonlyArray<{ readonly subject: string }>) =>
    Effect.gen(function* () {
      const subjects = Arr.dedupe(events.map((event) => event.subject));
      if (subjects.length === 0) {
        return [];
      }
      const rows = yield* eventWorkRows(db, scope, subjects);
      const works = yield* Effect.forEach(
        Object.values(Arr.groupBy(rows, (row) => row.id)),
        (group) =>
          Effect.map(headlineOf(scope.orgId, group[0]), (headline) =>
            group.map((row) => ({
              subject: row.subject,
              id: row.id,
              ...headline,
            }))
          )
      );
      return yield* decodeWorks(works.flat()).pipe(Effect.orDie);
    });
