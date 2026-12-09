import { type SQL, sql } from "drizzle-orm";
import { type Audience, liveAt, probe } from "./visible";

export interface MemberScope extends Audience {
  readonly asOfSeq: number;
  readonly orgId: string;
}

export const memberEvents = sql`ledger.work_members m
  join ledger.events e on e.org_id = m.org_id and e.subject = m.subject`;

export const memberScope = (scope: MemberScope): SQL =>
  sql`m.org_id = w.org_id and m.work_id = w.id and ${liveAt("m", scope.asOfSeq)} and ${probe.visible(scope, scope.asOfSeq)}`;
