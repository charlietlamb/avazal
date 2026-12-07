import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Option, Schema } from "effect";
import type { LedgerEvent } from "../schema/ledger-event";
import {
  factsOf,
  needsFacts,
  refLabel,
  refTarget,
  type SubjectFacts,
} from "../schema/subject-label";
import { openBody } from "./event-body";
import type { LedgerDb } from "./ledger-db";
import { textArray } from "./pg-array";
import { select } from "./store-call";
import { visible } from "./visible";
import type { WorkScope } from "./work-repository";

const RootRow = Schema.Struct({
  subject: Schema.String,
  id: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
});

const rootRows = (db: LedgerDb, scope: WorkScope, subjects: string[]) =>
  select(
    db,
    RootRow,
    sql`select distinct on (e.subject) e.subject, e.id, e.body from ledger.events e
      where e.subject = any(${textArray(subjects)}) and ${visible(scope, scope.asOfSeq)}
      order by e.subject, e.occurred_at, e.id`
  );

const rootFacts = (orgId: string, row: typeof RootRow.Type) =>
  Effect.map(openBody(orgId, row.id, row.body), (body) =>
    Option.match(body, {
      onNone: (): [string, SubjectFacts] => [row.subject, {}],
      onSome: ({ data, title }): [string, SubjectFacts] => [
        row.subject,
        factsOf(data, title),
      ],
    })
  );

export const makeRefLabels =
  (db: LedgerDb) =>
  <E extends LedgerEvent>(scope: WorkScope, events: readonly E[]) =>
    Effect.gen(function* () {
      const subjects = Arr.dedupe(
        events.flatMap((event) =>
          event.refs.map((ref) => refTarget(event, ref))
        )
      ).filter(needsFacts);
      const rows =
        subjects.length === 0 ? [] : yield* rootRows(db, scope, subjects);
      const roots = new Map(
        yield* Effect.forEach(rows, (row) => rootFacts(scope.orgId, row), {
          concurrency: "unbounded",
        })
      );
      return events.map((event) => ({
        ...event,
        refs: event.refs.map((ref) => ({
          ...ref,
          label: refLabel(event, ref, roots),
        })),
      }));
    });
