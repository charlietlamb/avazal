import { type SQL, sql } from "drizzle-orm";
import { holds, liveAt, probe } from "./visible";
import type { WorkScope } from "./work-repository";

export const visibleWorkMember = (scope: WorkScope): SQL =>
  sql`${liveAt("m", scope.asOfSeq)} and ${probe.visibleSubject(scope, scope.asOfSeq, sql`m.subject`)}`;

export const populated = (scope: WorkScope): SQL =>
  holds(
    sql`exists (
    select 1 from ledger.work_members m
    where m.org_id = w.org_id and m.work_id = w.id and m.kind = 'part_of' and ${visibleWorkMember(scope)})`
  );
