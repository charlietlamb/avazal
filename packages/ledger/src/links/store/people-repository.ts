import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import { PersonMatch } from "../../schema/identity";
import type { PeopleQuery, PeopleResult } from "../../schema/people-find";
import type { LedgerDb } from "../../store/ledger-db";
import { select } from "../../store/store-call";
import type { ViewerShape } from "../../store/viewer";
import { liveAt } from "../../store/visible";

const MAX_PEOPLE = 5;

const Joined = Schema.Struct({
  ...PersonMatch.fields,
  applied: Schema.Boolean,
});

const joinsOf = (db: LedgerDb, orgId: string, asOfSeq: number, actor: string) =>
  select(
    db,
    Joined,
    sql`select i.person_id as "personId", i.tier, i.confidence, i.applied from ledger.identities i
      where i.org_id = ${orgId} and i.actor = ${actor} and i.tier <> 'rejected' and ${liveAt("i", asOfSeq)}
      order by i.applied desc, i.confidence desc, i.person_id
      limit ${MAX_PEOPLE}`
  );

const matchOf = ({ applied: _, ...person }: typeof Joined.Type) => person;

export const findPeople = (
  db: LedgerDb,
  viewer: ViewerShape,
  asOfSeq: number,
  query: PeopleQuery
): Effect.Effect<PeopleResult, StoreUnavailable> => {
  if ("me" in query) {
    return Effect.succeed(
      viewer.person === undefined
        ? { match: "candidates", people: [] }
        : {
            match: "exact",
            people: [
              { personId: viewer.person, tier: "verified", confidence: 1 },
            ],
          }
    );
  }
  return Effect.map(joinsOf(db, viewer.orgId, asOfSeq, query.actor), (rows) => {
    const applied = rows.find((row) => row.applied);
    return applied
      ? { match: "exact", people: [matchOf(applied)] }
      : { match: "candidates", people: rows.map(matchOf) };
  });
};
