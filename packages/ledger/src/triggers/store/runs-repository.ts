import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { type FireId, type PersonId, TriggerId } from "../../schema/ids";
import { MAX_RUNS } from "../../schema/trigger-runs";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { select, storeCall } from "../../store/store-call";
import { audienceOf, visible } from "../../store/visible";
import { GMAIL_RECEIVED_PICK, GMAIL_RECEIVED_TYPE } from "../catalogue";
import { EVALUATE_DESTINATION, IN_AVAZAL } from "../destinations";
import { FIRES_CHANNEL } from "./fires-repository";
import { liveCandidate } from "./live-candidate";

export const RunRow = Schema.Struct({
  id: Schema.String,
  trigger_id: TriggerId,
  chain_id: Nullable(Schema.String),
  event_id: Schema.String,
  cause: Schema.String,
  per_event: Schema.Boolean,
  destination: Schema.String,
  state: Schema.String,
  outcome: Nullable(Schema.String),
  reason: Nullable(Schema.String),
  created_at: Instant,
  settled_at: Nullable(Instant),
});
export type RunRow = typeof RunRow.Type;

export const visibleRun = (includeEvents: boolean) =>
  sql`(${includeEvents} or not f.per_event) and f.destination <> ${EVALUATE_DESTINATION}
    and f.outcome is distinct from 'held'`;

const ownedRuns = (
  orgId: string,
  ownerId: PersonId,
  includeEvents: boolean,
  where: SQL
) => sql`
  select f.id, f.trigger_id, case when f.per_event then f.chain_work_id else f.work_id end as chain_id,
    f.event_id, f.cause, f.per_event, f.destination, f.state, f.outcome, f.reason, f.created_at, f.settled_at
  from ledger.fires f
  join ledger.triggers t on t.org_id = f.org_id and t.id = f.trigger_id
  where f.org_id = ${orgId} and t.owner_id = ${ownerId} and ${visibleRun(includeEvents)} and ${where}
  order by f.created_at desc, f.id limit ${MAX_RUNS}`;

export const runRows = (
  db: LedgerReader,
  orgId: string,
  ownerId: PersonId,
  triggerId?: TriggerId,
  includeEvents = false
) =>
  select(
    db,
    RunRow,
    ownedRuns(
      orgId,
      ownerId,
      includeEvents,
      triggerId === undefined ? sql`true` : sql`f.trigger_id = ${triggerId}`
    )
  );

export const runRow = (
  db: LedgerReader,
  orgId: string,
  ownerId: PersonId,
  id: FireId,
  includeEvents = false
) =>
  select(
    db,
    RunRow,
    ownedRuns(orgId, ownerId, includeEvents, sql`f.id = ${id}`)
  );

const RETRYABLE = sql`f.outcome is distinct from 'unknown'
  and (f.state = 'failed' or f.outcome = 'not_sent')`;

export const retryRun = (
  db: LedgerDb,
  orgId: string,
  ownerId: PersonId,
  id: FireId,
  event?: { readonly revision: string; readonly upTo: number }
) => {
  const perEvent = event !== undefined;
  const eventGate = event
    ? sql`and t.enabled and f.revision = ${event.revision}
      and t.enabled_at = f.armed_at
      and encode(sha256(t.spec), 'hex') = ${event.revision}
      and exists (
        select 1 from ledger.events e where e.id = f.event_id
          and ${visible(audienceOf({ orgId, person: ownerId }), event.upTo)} and ${liveCandidate(event.upTo)}
      )`
    : sql``;
  return storeCall(() =>
    db.transaction(async (tx) => {
      const { rows } = await tx.execute(sql`
        update ledger.fires f
        set state = 'pending', outcome = null, reason = null, delivery = null,
          settled_at = null, attempts = 0, lease_until = null, lease_token = null
        from ledger.triggers t
        where f.org_id = ${orgId} and f.id = ${id} and f.per_event = ${perEvent}
          and f.destination not in (${EVALUATE_DESTINATION}, ${IN_AVAZAL})
          and f.cause <> ${GMAIL_RECEIVED_PICK}
          and not exists (
            select 1 from ledger.events e where e.org_id = f.org_id and e.id = f.event_id
              and e.type = ${GMAIL_RECEIVED_TYPE}
          )
          and ${RETRYABLE} ${eventGate}
          and t.org_id = f.org_id and t.id = f.trigger_id and t.owner_id = ${ownerId}
        returning f.id`);
      if (rows.length > 0) {
        await tx.execute(sql`select pg_notify(${FIRES_CHANNEL}, ${orgId})`);
      }
      return rows.length > 0;
    })
  );
};
