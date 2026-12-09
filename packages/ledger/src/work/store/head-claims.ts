import { type SQL, sql } from "drizzle-orm";

const fromSubject = sql`coalesce((select v.subject from ledger.events v where v.org_id = g.org_id and v.id = g.from_ref), g.from_ref)`;

const fromRefs = sql`array(
  with s as (select ${fromSubject} as ref)
  select ref from s
  union select c.id from ledger.events c, s where c.org_id = g.org_id and c.subject = s.ref)`;

const fromIs = (alias: string) =>
  sql`${sql.raw(alias)}.from_ref = any(${fromRefs})`;

const claimOf = (alias: string) => {
  const edge = sql.raw(alias);
  return sql`coalesce((select min(l.seq) from ledger.events c join ledger.events l on l.org_id = c.org_id and l.logical_id = c.logical_id where c.org_id = ${edge}.org_id and c.id = ${edge}.event_id), ${edge}.seq)`;
};

export const lostHeadClaim = (live: (alias: string) => SQL) => sql`(
  g.rel = 'child_of' and g.to_ref like 'github:%/pull/%' and ${fromSubject} like 'github:%/commit/%'
  and exists (
    select 1 from ledger.edges h join ledger.events p on p.org_id = h.org_id and p.id = h.event_id
    where h.org_id = g.org_id and ${live("h")} and h.rel = 'child_of' and h.to_ref = g.to_ref and ${fromIs("h")}
      and p.subject = g.to_ref and starts_with(p.type, 'github.pull_request.') and p.type <> 'github.pull_request.merged')
  and exists (
    select 1 from ledger.edges o
    where o.org_id = g.org_id and ${live("o")} and o.rel = 'child_of' and o.tier <> 'rejected'
      and o.to_ref like 'github:%/pull/%' and o.to_ref <> g.to_ref and ${fromIs("o")}
      and ${claimOf("o")} < ${claimOf("g")}))`;
