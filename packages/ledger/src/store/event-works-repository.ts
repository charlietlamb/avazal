import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { MAX_PAGE } from "../schema/page";
import { chainMembership } from "./chain-membership";
import { Nullable } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { textArray } from "./pg-array";
import { select } from "./store-call";
import { visibleAnchor } from "./visible";
import {
  HeadlineRow,
  headlineColumns,
  headlineJoin,
} from "./work-headline-repository";
import type { WorkScope } from "./work-repository";

const EventWorkRow = Schema.Struct({
  subject: Schema.String,
  id: Schema.String,
  anchor: Nullable(Schema.String),
  ...HeadlineRow.fields,
});

export interface EventRef {
  readonly id: string;
  readonly subject: string;
}

export const eventWorkRows = (
  db: LedgerDb,
  scope: WorkScope,
  events: readonly EventRef[]
) => {
  const { orgId, asOfSeq } = scope;
  return select(
    db,
    EventWorkRow,
    sql`
    select distinct on (e.subject) e.subject, w.id, ${visibleAnchor(scope, asOfSeq, sql`w.anchor`)} as anchor,
      ${headlineColumns}
    from unnest(${textArray(events.map((event) => event.id))}, ${textArray(events.map((event) => event.subject))}) as e(id, subject)
    join ${chainMembership(orgId, asOfSeq)}
    join ledger.work_items w on w.org_id = ${orgId} and w.id = m.work_id
    ${headlineJoin(scope, asOfSeq)}
    order by e.subject limit ${MAX_PAGE}`
  );
};
