import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { Position } from "./cursor";
import {
  EventRow,
  eventColumns,
  Instant,
  keysetBefore,
  Nullable,
} from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { select } from "./store-call";
import { appliedIdentity, liveAt, visible, visibleAnchor } from "./visible";

export interface TimelineScope {
  readonly actor?: string;
  readonly asOfSeq: number;
  readonly from?: Date;
  readonly orgId: string;
  readonly person?: string;
  readonly to?: Date;
}

const OptionalText = Nullable(Schema.String);

const GroupRow = Schema.Struct({
  ...EventRow.fields,
  group_id: Schema.String,
  work_id: OptionalText,
  work_state: OptionalText,
  work_anchor: OptionalText,
  work_merged_into: OptionalText,
  work_opened_at: Nullable(Instant),
  work_last_at: Nullable(Instant),
});
export type GroupRow = typeof GroupRow.Type;

const actors = (scope: TimelineScope): SQL =>
  scope.person === undefined
    ? sql`select ${scope.actor ?? ""}::text as actor`
    : sql`select i.actor from ledger.identities i
        where i.org_id = ${scope.orgId} and i.person_id = ${scope.person} and ${appliedIdentity(scope.asOfSeq)}`;

const inWindow = ({ from, to }: TimelineScope) =>
  sql`${from === undefined ? sql`true` : sql`e.occurred_at >= ${from.toISOString()}::timestamptz`}
    and ${to === undefined ? sql`true` : sql`e.occurred_at < ${to.toISOString()}::timestamptz`}`;

const after = (position: Position | undefined) =>
  position === undefined
    ? sql`true`
    : keysetBefore(sql`g.occurred_at`, sql`g.group_id`, position);

export const timelineGroups = (
  db: LedgerDb,
  scope: TimelineScope,
  position: Position | undefined,
  limit: number
) => {
  const { orgId, asOfSeq } = scope;
  return select(
    db,
    GroupRow,
    sql`
    with mine as (
      select e.*, m.work_id, coalesce(m.work_id, e.subject) as group_id
      from ledger.events e
      left join ledger.work_members m
        on m.org_id = e.org_id and m.subject = e.subject and m.kind = 'part_of' and ${liveAt("m", asOfSeq)}
      where e.actor in (${actors(scope)}) and ${inWindow(scope)} and ${visible(orgId, asOfSeq)}
    ), latest as (
      select distinct on (e.group_id) e.* from mine e
      order by e.group_id, e.occurred_at desc, e.id desc
    )
    select ${eventColumns(orgId, asOfSeq)}, g.group_id, g.work_id,
      w.state as work_state, ${visibleAnchor(orgId, asOfSeq, sql`w.anchor`)} as work_anchor, w.merged_into as work_merged_into,
      w.opened_at as work_opened_at, w.last_at as work_last_at
    from latest g
    join ledger.events e on e.org_id = g.org_id and e.id = g.id
    left join ledger.work_items w on w.org_id = g.org_id and w.id = g.work_id
    where ${after(position)}
    order by g.occurred_at desc, g.group_id desc
    limit ${limit}`
  );
};
