import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { NOT_A_PERSON } from "../identity/person-actor";
import { MAX_SUMMARY } from "../schema/work-list";
import type { LedgerDb } from "./ledger-db";
import { textArray } from "./pg-array";
import { select } from "./store-call";
import { appliedIdentity } from "./visible";
import {
  type MemberScope,
  memberEvents,
  memberScope,
} from "./work-member-events";

export const MemberSummaryRow = Schema.Struct({
  id: Schema.String,
  kinds: Schema.Array(Schema.String),
  people: Schema.Array(
    Schema.Struct({
      actor: Schema.String,
      person: Schema.optional(Schema.String),
    })
  ),
});
export type MemberSummaryRow = typeof MemberSummaryRow.Type;

const kinds = (scope: MemberScope) =>
  sql`array(select distinct split_part(e.type, '.', 1) as kind from ${memberEvents}
    where ${memberScope(scope)} order by kind limit ${MAX_SUMMARY})`;

const people = (scope: MemberScope) =>
  sql`coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('actor', p.actor, 'person', p.person_id)) order by p.n desc, p.actor)
    from (
      select i.person_id, mode() within group (order by e.actor) as actor, count(*) as n from ${memberEvents}
      left join ledger.identities i on i.org_id = e.org_id and i.actor = e.actor and ${appliedIdentity(scope.asOfSeq)}
      where ${memberScope(scope)} and (i.person_id is not null or e.actor !~ ${NOT_A_PERSON.source})
      group by i.person_id, case when i.person_id is null then e.actor end
      order by n desc, actor limit ${MAX_SUMMARY}
    ) p), '[]'::jsonb)`;

export const memberSummaries = (
  db: LedgerDb,
  scope: MemberScope,
  ids: readonly string[]
) =>
  ids.length === 0
    ? Effect.succeed<readonly MemberSummaryRow[]>([])
    : select(
        db,
        MemberSummaryRow,
        sql`
        select w.id, ${kinds(scope)} as kinds, ${people(scope)} as people
        from ledger.work_items w
        where w.org_id = ${scope.orgId} and w.id = any(${textArray(ids)})`
      );
