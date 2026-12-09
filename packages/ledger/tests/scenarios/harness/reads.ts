import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { rows } from "../../support/test-store";
import type { Org } from "./synthetic-org";

export const eventsOf = (org: Org) =>
  rows<{
    type: string;
    subject: string;
    actor: string | null;
    sourceKind: string | null;
  }>(
    sql`select e.type, e.subject, e.actor, s.kind as "sourceKind"
        from ledger.events e
        left join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
        where e.org_id = ${org.id} and e.type not like 'avazal.%' order by e.seq`
  );

export const failedDeliveries = (org: Org) =>
  rows<{ state: string; reason: string | null }>(
    sql`select state, reason from ledger.deliveries where org_id = ${org.id} and (state <> 'done' or reason is not null)`
  );

export const itemsOf = (org: Org) =>
  rows<{ anchor: string; state: string }>(
    sql`select anchor, state from ledger.work_items where org_id = ${org.id} order by anchor`
  );

export const chainOf = (org: Org, subject: string) =>
  Effect.map(
    rows<{ subject: string }>(
      sql`select m.subject from ledger.work_members m
        join ledger.work_members s on s.org_id = m.org_id and s.work_id = m.work_id and s.until_seq is null
        where m.org_id = ${org.id} and s.subject = ${subject} and m.until_seq is null
        order by m.subject`
    ),
    (found) => [...new Set(found.map((row) => row.subject))]
  );
