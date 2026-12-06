import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { Position } from "./cursor";
import { keysetBefore, microsOf } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { personActors } from "./person-actors";
import { select } from "./store-call";
import { inWindow, type TimeWindow } from "./time-window";
import { visibleAnchor } from "./visible";
import { headlineColumns, headlineJoin } from "./work-headline-repository";
import {
  type MemberScope,
  memberEvents,
  memberScope,
} from "./work-member-events";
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
    : sql`exists (select 1 from ${memberEvents}
        where ${memberScope(scope)}
          and e.actor in (${personActors(scope.orgId, scope.person, scope.asOfSeq)}))`;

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
      ${microsOf(sql`w.last_at`)} as last_micros, ${headlineColumns}, ${statusColumns}
    from (
      select * from ${pinnedItems(scope)} w
      where ${inWindow(sql`w.last_at`, scope)}
        and ${after(position)} and ${populated({ orgId, asOfSeq })} and ${involving(scope)}
      order by w.last_at desc, w.id desc
      limit ${limit}
    ) w
    ${headlineJoin(orgId, asOfSeq)}
    ${statusJoin(orgId, asOfSeq)}
    order by w.last_at desc, w.id desc`
  );
};
