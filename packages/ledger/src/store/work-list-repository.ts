import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { Position } from "./cursor";
import { keysetBefore, microsOf } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { personActors } from "./person-actors";
import { select } from "./store-call";
import { appliedIdentity, liveAt, visible, visibleAnchor } from "./visible";
import { headlineColumns, headlineJoin } from "./work-headline-repository";
import { populated } from "./work-populated";
import { WorkRow } from "./work-row";

export interface WorkListScope {
  readonly asOfSeq: number;
  readonly from?: Date;
  readonly orgId: string;
  readonly person?: string;
  readonly to?: Date;
}

const MAX_SUMMARY = 8;

export const ListRow = Schema.Struct({
  ...WorkRow.fields,
  last_micros: Schema.NumberFromString,
  kinds: Schema.Array(Schema.String),
  people: Schema.Array(Schema.String),
});
export type ListRow = typeof ListRow.Type;

const memberEvents = sql`ledger.work_members m
  join ledger.events e on e.org_id = m.org_id and e.subject = m.subject`;

const memberScope = ({ orgId, asOfSeq }: WorkListScope): SQL =>
  sql`m.org_id = w.org_id and m.work_id = w.id and ${liveAt("m", asOfSeq)} and ${visible(orgId, asOfSeq)}`;

const kinds = (scope: WorkListScope) =>
  sql`array(select distinct split_part(e.type, '.', 1) as kind from ${memberEvents}
    where ${memberScope(scope)} order by kind limit ${MAX_SUMMARY})`;

const people = (scope: WorkListScope) =>
  sql`array(select i.person_id from ${memberEvents}
    join ledger.identities i on i.org_id = e.org_id and i.actor = e.actor and ${appliedIdentity(scope.asOfSeq)}
    where ${memberScope(scope)}
    group by i.person_id order by count(*) desc, i.person_id limit ${MAX_SUMMARY})`;

const involving = (scope: WorkListScope): SQL =>
  scope.person === undefined
    ? sql`true`
    : sql`exists (select 1 from ${memberEvents}
        where ${memberScope(scope)}
          and e.actor in (${personActors(scope.orgId, scope.person, scope.asOfSeq)}))`;

const inWindow = ({ from, to }: WorkListScope) =>
  sql`${from === undefined ? sql`true` : sql`w.last_at >= ${from.toISOString()}::timestamptz`}
    and ${to === undefined ? sql`true` : sql`w.last_at < ${to.toISOString()}::timestamptz`}`;

const after = (position: Position | undefined) =>
  position === undefined
    ? sql`true`
    : keysetBefore(sql`w.last_at`, sql`w.id`, position);

export const workListRows = (
  db: LedgerDb,
  scope: WorkListScope,
  position: Position | undefined,
  limit: number
) => {
  const { orgId, asOfSeq } = scope;
  return select(
    db,
    ListRow,
    sql`
    select w.id, w.state, ${visibleAnchor(orgId, asOfSeq, sql`w.anchor`)} as anchor, w.merged_into, w.opened_at, w.last_at,
      ${microsOf(sql`w.last_at`)} as last_micros, ${headlineColumns},
      ${kinds(scope)} as kinds, ${people(scope)} as people
    from (
      select * from ledger.work_items w
      where w.org_id = ${orgId} and w.merged_into is null and ${inWindow(scope)}
        and ${after(position)} and ${populated(orgId, asOfSeq)} and ${involving(scope)}
      order by w.last_at desc, w.id desc
      limit ${limit}
    ) w
    ${headlineJoin(orgId, asOfSeq)}
    order by w.last_at desc, w.id desc`
  );
};
