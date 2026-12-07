import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { appliedIdentity } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";

const ActorRow = Schema.Struct({
  person_id: Schema.String,
  actor: Schema.String,
});

export const actorsOfPeople = (
  db: LedgerReader,
  scope: WorkScope,
  people: readonly string[]
) =>
  Effect.map(
    select(
      db,
      ActorRow,
      sql`select i.person_id, i.actor from ledger.identities i
        where i.org_id = ${scope.orgId} and i.person_id = any(${textArray(people)})
          and ${appliedIdentity(scope.asOfSeq)}`
    ),
    (rows) => (person: string | undefined) =>
      new Set(
        rows.flatMap((row) => (row.person_id === person ? [row.actor] : []))
      )
  );
