import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { MAX_PAGE } from "../schema/page";
import { Nullable } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { textArray } from "./pg-array";
import { select } from "./store-call";
import { liveAt, visibleAnchor } from "./visible";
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

export const eventWorkRows = (
  db: LedgerDb,
  scope: WorkScope,
  subjects: readonly string[]
) => {
  const { orgId, asOfSeq } = scope;
  return select(
    db,
    EventWorkRow,
    sql`
    select m.subject, w.id, ${visibleAnchor(scope, asOfSeq, sql`w.anchor`)} as anchor,
      ${headlineColumns}
    from ledger.work_members m
    join ledger.work_items w on w.org_id = m.org_id and w.id = m.work_id
    ${headlineJoin(scope, asOfSeq)}
    where m.org_id = ${orgId} and m.kind = 'part_of' and ${liveAt("m", asOfSeq)}
      and m.subject = any(${textArray(subjects)})
      order by m.subject limit ${MAX_PAGE}`
  );
};
