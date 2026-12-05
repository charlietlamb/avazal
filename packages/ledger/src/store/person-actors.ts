import { type SQL, sql } from "drizzle-orm";
import { appliedIdentity } from "./visible";

export const personActors = (
  orgId: string,
  person: string,
  asOfSeq: number
): SQL =>
  sql`select i.actor from ledger.identities i
    where i.org_id = ${orgId} and i.person_id = ${person} and ${appliedIdentity(asOfSeq)}`;
