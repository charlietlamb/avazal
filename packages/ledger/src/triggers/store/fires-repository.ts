import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { exhausted, reclaimable } from "../../db/lease-sql";
import { Instant, Nullable } from "../../store/event-columns";
import { hashedId } from "../../store/event-version";
import type { LedgerDb, LedgerReader, LedgerTx } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";
import { sweepTables } from "../../sweeper/sweep-job";
import type { Settlement } from "../delivery";
import { EVALUATE_DESTINATION, ME } from "../destinations";
import type { StoredTrigger } from "./trigger-repository";

export const FIRES_CHANNEL = sweepTables.fires.channel;
export const INTERRUPTED = "interrupted";

export interface NewFire {
  readonly cause: string;
  readonly destination: string;
  readonly eventId: string;
  readonly triggerId: string;
  readonly workId: string;
}

export interface NewEventFire extends NewFire {
  readonly armedAt: Date;
  readonly chainWorkId?: string;
  readonly revision: string;
}

export const insertEventFire = (
  orgId: string,
  fire: NewEventFire,
  now: Date
) => sql`
  insert into ledger.fires
    (org_id, id, trigger_id, work_id, cause, destination, event_id, created_at, per_event, chain_work_id, revision, armed_at)
  values (
    ${orgId}, ${hashedId("fir", orgId, fire.triggerId, { eventId: fire.eventId }, fire.destination)},
    ${fire.triggerId}, ${fire.eventId}, ${fire.cause}, ${fire.destination}, ${fire.eventId},
    ${now}, true, ${fire.chainWorkId ?? null}, ${fire.revision}, ${fire.armedAt})
  on conflict do nothing returning id`;

const Cursor = Schema.Struct({ seq: Schema.NumberFromString });

const fireIdOf = (orgId: string, fire: NewFire) =>
  hashedId(
    "fir",
    orgId,
    fire.triggerId,
    fire.workId,
    fire.cause,
    ...(fire.destination === ME ? [] : [fire.destination])
  );

export const matchedSeq = async (db: LedgerReader, orgId: string) =>
  rowsOf(Cursor)(
    (
      await db.execute(
        sql`select seq::text as seq from ledger.trigger_cursors where org_id = ${orgId}`
      )
    ).rows
  )[0]?.seq ?? 0;

const insertFire = (orgId: string, fire: NewFire, now: Date) => sql`
  insert into ledger.fires (org_id, id, trigger_id, work_id, cause, destination, event_id, created_at)
  select ${orgId}, ${fireIdOf(orgId, fire)}, ${fire.triggerId}, ${fire.workId}, ${fire.cause}, ${fire.destination}, ${fire.eventId}, ${now}
  where not exists (
    select 1 from ledger.fires f
    join ledger.work_items w on w.org_id = f.org_id and w.id = f.work_id
    where f.org_id = ${orgId} and f.trigger_id = ${fire.triggerId} and f.cause = ${fire.cause}
      and not f.per_event and f.destination = ${fire.destination} and w.merged_into = ${fire.workId})
  on conflict do nothing
  returning id`;

export const saveFires = (
  db: LedgerDb,
  orgId: string,
  fires: readonly NewFire[],
  upTo: number,
  now: Date
) =>
  db.transaction(async (tx) => {
    let inserted = 0;
    for (const fire of fires) {
      inserted += (await tx.execute(insertFire(orgId, fire, now))).rows.length;
    }
    await tx.execute(sql`
      insert into ledger.trigger_cursors (org_id, seq) values (${orgId}, ${upTo})
      on conflict (org_id) do update set seq = greatest(ledger.trigger_cursors.seq, excluded.seq)`);
    if (inserted > 0) {
      await tx.execute(sql`select pg_notify(${FIRES_CHANNEL}, ${orgId})`);
    }
    return inserted;
  });

export const ClaimedFire = Schema.Struct({
  orgId: Schema.String,
  id: Schema.String,
  triggerId: Schema.String,
  workId: Schema.String,
  cause: Schema.String,
  destination: Schema.String,
  eventId: Schema.String,
  perEvent: Schema.Boolean,
  attempts: Schema.Number,
  armedAt: Nullable(Instant),
  chainWorkId: Nullable(Schema.String),
  revision: Nullable(Schema.String),
  seq: Nullable(Schema.NumberFromString),
  type: Nullable(Schema.String),
});
export type ClaimedFire = typeof ClaimedFire.Type;

export interface FireLease {
  readonly maxAttempts: number;
  readonly now: Date;
  readonly token: string;
  readonly until: Date;
}

const slackOwner = sql`destination = ${ME} and cause in ('messages.message', 'messages.reply')`;

const scopeOf = {
  legacy: sql`not per_event`,
  event: sql`per_event and destination <> ${EVALUATE_DESTINATION} and not (${slackOwner})`,
  slackOwner: sql`per_event and ${slackOwner}`,
  evaluation: sql`per_event and destination = ${EVALUATE_DESTINATION}`,
} satisfies Record<string, SQL>;

export const claimFires = async (
  db: LedgerDb,
  limit: number,
  lease: FireLease,
  lane: keyof typeof scopeOf = "legacy",
  judgeAvailable = true
) => {
  const scope =
    (lane === "event" || lane === "slackOwner") && !judgeAvailable
      ? sql`${scopeOf[lane]} and not exists (
        select 1 from ledger.fires evaluation
        where evaluation.org_id = queued.org_id and evaluation.trigger_id = queued.trigger_id
          and evaluation.event_id = queued.event_id and evaluation.per_event
          and evaluation.destination = ${EVALUATE_DESTINATION}
          and evaluation.revision = queued.revision and evaluation.armed_at = queued.armed_at
          and evaluation.reason = 'semantic_matched'
      )`
      : scopeOf[lane];
  if (lane !== "legacy") {
    await db.execute(sql`
      update ledger.fires queued
      set state = 'failed', settled_at = ${lease.now}, lease_until = null, lease_token = null,
        reason = ${lane === "evaluation" ? "semantic_unavailable" : "attempts"}
      where ${scope} and outcome is null and ${exhausted(lease.now, lease.maxAttempts)}`);
  }
  await db.execute(sql`
    update ledger.fires queued
    set state = 'done', reason = ${INTERRUPTED}, settled_at = ${lease.now},
      lease_until = null, lease_token = null
    where ${scope} and state = 'leased' and lease_until < ${lease.now} and outcome = 'unknown'`);
  const { rows } = await db.execute(sql`
    with claimed as (
      update ledger.fires f
      set state = 'leased', lease_until = ${lease.until}, lease_token = ${lease.token}, attempts = f.attempts + 1
      where (f.org_id, f.id) in (
        select org_id, id from ledger.fires queued
        where ${reclaimable(lease.now, lease.maxAttempts)} and outcome is null and ${scope}
        order by created_at limit ${limit}
        for update skip locked
      )
      returning f.org_id, f.id, f.trigger_id, f.work_id, f.cause, f.destination, f.event_id,
        f.per_event, f.attempts, f.armed_at, f.chain_work_id, f.revision
    )
    select c.org_id as "orgId", c.id, c.trigger_id as "triggerId", c.work_id as "workId",
      c.cause, c.destination, c.event_id as "eventId", e.seq::text as seq, e.type
    , c.per_event as "perEvent", c.attempts, c.armed_at as "armedAt", c.chain_work_id as "chainWorkId", c.revision
    from claimed c
    left join ledger.events e on e.org_id = c.org_id and e.id = c.event_id`);
  return rowsOf(ClaimedFire)(rows);
};

export const holdCurrentTrigger = async (
  tx: LedgerTx,
  fire: ClaimedFire,
  trigger: StoredTrigger
) => {
  const current = await tx.execute(sql`
    select id from ledger.triggers
    where org_id = ${fire.orgId} and id = ${fire.triggerId} and enabled
      and enabled_at is not distinct from ${trigger.enabledAt ?? null}::timestamptz
      and encode(sha256(spec), 'hex') = ${trigger.revision}
    for share`);
  return current.rows.length > 0;
};

const sameLease = (fire: ClaimedFire, token: string) => sql`
  org_id = ${fire.orgId} and id = ${fire.id} and lease_token = ${token}
  and per_event = ${fire.perEvent} and destination <> ${EVALUATE_DESTINATION}`;

export const markSending = (
  db: LedgerDb,
  fire: ClaimedFire,
  token: string,
  trigger: StoredTrigger,
  authorize?: (tx: LedgerTx) => Promise<boolean>
) =>
  db.transaction(async (tx) => {
    const pending =
      authorize === undefined
        ? sql`outcome is null`
        : sql`(outcome is null or outcome = 'unknown') and lease_until > clock_timestamp()`;
    const held = await tx.execute(sql`
      select id from ledger.fires
      where ${sameLease(fire, token)} and ${pending} for update`);
    if (
      held.rows.length === 0 ||
      !(await (authorize?.(tx) ?? holdCurrentTrigger(tx, fire, trigger)))
    ) {
      return false;
    }
    const { rows } = await tx.execute(sql`
      update ledger.fires set outcome = 'unknown'
      where ${sameLease(fire, token)} and ${pending}
      returning id`);
    return rows.length > 0;
  });

export const routeFire = (
  db: LedgerDb,
  fire: ClaimedFire,
  token: string,
  [first, ...rest]: readonly [string, ...string[]]
) =>
  db.transaction(async (tx) => {
    if (rest.length > 0) {
      const routed = sql.join(
        rest.map(
          (destination) =>
            sql`(${hashedId("fir", fire.orgId, fire.id, destination)}, ${destination})`
        ),
        sql`, `
      );
      await tx.execute(sql`
        insert into ledger.fires
          (org_id, id, trigger_id, work_id, cause, destination, event_id, created_at, per_event, chain_work_id, revision, armed_at)
        select org_id, routed_id, trigger_id, work_id, cause, routed_to, event_id,
          created_at, per_event, chain_work_id, revision, armed_at
        from ledger.fires, (values ${routed}) as routed (routed_id, routed_to)
        where ${sameLease(fire, token)}
        on conflict do nothing`);
    }
    await tx.execute(sql`
      update ledger.fires
      set destination = ${first}, state = 'pending', attempts = 0, lease_until = null, lease_token = null
      where ${sameLease(fire, token)}`);
    await tx.execute(sql`select pg_notify(${FIRES_CHANNEL}, ${fire.orgId})`);
  });

export const settleFire = (
  db: LedgerDb,
  fire: ClaimedFire,
  token: string,
  { outcome, reason, delivery }: Settlement,
  now: Date
) =>
  db.execute(sql`
    update ledger.fires
    set state = 'done', outcome = ${outcome}, reason = ${reason ?? null},
      delivery = ${delivery === undefined ? null : JSON.stringify(delivery)}::jsonb,
      settled_at = ${now}, lease_until = null, lease_token = null
    where ${sameLease(fire, token)}`);
