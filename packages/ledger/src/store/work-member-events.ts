import { type SQL, sql } from "drizzle-orm";
import { liveAt, visible } from "./visible";

export interface MemberScope {
  readonly asOfSeq: number;
  readonly orgId: string;
}

export const memberEvents = sql`ledger.work_members m
  join ledger.events e on e.org_id = m.org_id and e.subject = m.subject`;

export const memberScope = ({ orgId, asOfSeq }: MemberScope): SQL =>
  sql`m.org_id = w.org_id and m.work_id = w.id and ${liveAt("m", asOfSeq)} and ${visible(orgId, asOfSeq)}`;
