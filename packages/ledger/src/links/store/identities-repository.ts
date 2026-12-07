import { sql } from "drizzle-orm";
import { IdentityJoin, type IdentityQuery } from "../../schema/people-list";
import type { LedgerDb } from "../../store/ledger-db";
import { select } from "../../store/store-call";
import { liveAt } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";

const MAX_IDENTITIES = 100;

export const readIdentities = (
  db: LedgerDb,
  { orgId, asOfSeq }: WorkScope,
  query: IdentityQuery
) =>
  select(
    db,
    IdentityJoin,
    sql`select i.actor, i.person_id as "personId", i.tier, i.confidence, i.applied, m.method
      from ledger.identities i
      left join lateral (
        select l.method from ledger.identity_log l
        where l.org_id = i.org_id and l.actor = i.actor and l.person_id = i.person_id and l.seq <= i.seq
        order by l.seq desc limit 1
      ) m on true
      where i.org_id = ${orgId} and i.tier <> 'rejected' and ${liveAt("i", asOfSeq)}
        and (${query.person ?? null}::text is null or i.person_id = ${query.person ?? null})
        and (${query.suggested ?? false} is not true or (i.tier = 'inferred' and not i.applied))
      order by i.person_id, i.applied desc, i.confidence desc, i.actor
      limit ${MAX_IDENTITIES}`
  );
