import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Schema } from "effect";
import { isPersonActor } from "../../identity/person-actor";
import { personName } from "../../identity/person-name";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { appliedIdentity } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import type { StatedNames } from "./stated-names-repository";

const LinkedRow = Schema.Struct({
  person_id: Schema.String,
  actor: Schema.String,
});
type LinkedRow = typeof LinkedRow.Type;

export const linkedAccounts = (
  db: LedgerReader,
  scope: WorkScope,
  persons: readonly string[]
) =>
  persons.length === 0
    ? Effect.succeed<readonly LinkedRow[]>([])
    : select(
        db,
        LinkedRow,
        sql`select i.person_id, i.actor from ledger.identities i
          where i.org_id = ${scope.orgId} and i.person_id = any(${textArray(persons)})
            and ${appliedIdentity(scope.asOfSeq)}
          order by i.person_id, i.actor`
      ).pipe(
        Effect.map((rows) => rows.filter((row) => isPersonActor(row.actor)))
      );

export const linkedNames = (
  accounts: readonly LinkedRow[],
  stated: StatedNames
): StatedNames => {
  const nameOf = (actor: string) => stated.get(actor);
  return new Map(
    Object.values(Arr.groupBy(accounts, (row) => row.person_id)).flatMap(
      (rows) => {
        const actors = rows.map((row) => row.actor);
        const name = personName(actors, nameOf);
        return actors.map((actor) => [actor, name] as const);
      }
    )
  );
};
