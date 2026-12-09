import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { Position } from "./cursor";
import { keysetBefore, microsOf } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { personActors } from "./person-actors";
import { select } from "./store-call";
import { inWindow, type TimeWindow } from "./time-window";
import { liveAt, probe } from "./visible";
import { headlineColumns, headlineJoin } from "./work-headline-repository";
import { type MemberScope, memberEvents } from "./work-member-events";
import { pinnedItems } from "./work-pinned";
import { populated } from "./work-populated";
import { WorkRow } from "./work-row";
import { StatusRow, statusColumns, statusJoin } from "./work-status-repository";

export interface WorkListScope extends MemberScope, TimeWindow {
  readonly person?: string;
}

export const ListRow = Schema.Struct({
  ...WorkRow.fields,
  ...StatusRow.fields,
  last_micros: Schema.NumberFromString,
});
export type ListRow = typeof ListRow.Type;

const involving = (scope: WorkListScope): SQL =>
  scope.person === undefined
    ? sql`true`
    : sql`w.id in (select m.work_id from ${memberEvents}
        where m.org_id = ${scope.orgId} and ${liveAt("m", scope.asOfSeq)} and ${probe.visible(scope, scope.asOfSeq)}
          and e.actor in (${personActors(scope.orgId, scope.person, scope.asOfSeq)}))`;

const after = (position: Position | undefined) =>
  position === undefined
    ? sql`true`
    : keysetBefore(sql`w.last_at`, sql`w.id`, position);

const COLUMNS = sql`w.org_id, w.id, w.seq, w.state, w.anchor, w.opened_at, w.last_at`;

const candidates = (
  scope: WorkListScope,
  position: Position | undefined,
  limit: number
) => {
  const wanted = sql`${inWindow(sql`w.last_at`, scope)} and ${after(position)}
    and ${populated(scope)} and ${involving(scope)}`;
  const ordered = sql`order by w.last_at desc, w.id desc limit ${limit}`;
  return sql`(
    (select ${COLUMNS}, null::text as merged_into from ledger.work_items w
      where w.org_id = ${scope.orgId} and w.seq <= ${scope.asOfSeq} and ${wanted} ${ordered})
    union all
    (select ${COLUMNS}, w.merged_into from ${pinnedItems(scope)} w
      where w.seq > ${scope.asOfSeq} and ${wanted} ${ordered})
  )`;
};

export const workListRows = (
  db: LedgerDb,
  scope: WorkListScope,
  position: Position | undefined,
  limit: number
) => {
  const { asOfSeq } = scope;
  return select(
    db,
    ListRow,
    sql`
    select w.id, w.state, ${probe.visibleAnchor(scope, asOfSeq, sql`w.anchor`)} as anchor, w.merged_into, w.opened_at, w.last_at,
      ${microsOf(sql`w.last_at`)} as last_micros, ${headlineColumns}, ${statusColumns}
    from (
      select * from ${candidates(scope, position, limit)} w
      order by w.last_at desc, w.id desc
      limit ${limit}
    ) w
    ${headlineJoin(scope, asOfSeq)}
    ${statusJoin(scope, asOfSeq)}
    order by w.last_at desc, w.id desc`
  );
};
