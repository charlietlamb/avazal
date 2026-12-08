import { sql } from "drizzle-orm";
import type { LedgerDb } from "../../store/ledger-db";
import { destinationsOf, EVALUATE_DESTINATION } from "../destinations";
import {
  type ClaimedFire,
  FIRES_CHANNEL,
  holdCurrentTrigger,
  insertEventFire,
} from "./fires-repository";
import type { StoredTrigger } from "./trigger-repository";

const evaluationLease = (fire: ClaimedFire, token: string) => sql`
  org_id = ${fire.orgId} and id = ${fire.id} and lease_token = ${token}
  and per_event and destination = ${EVALUATE_DESTINATION}`;

export const finishEvaluation = (
  db: LedgerDb,
  fire: ClaimedFire,
  token: string,
  at: Date,
  reason: string
) =>
  db.execute(sql`
    update ledger.fires set state = 'done', reason = ${reason}, settled_at = ${at},
      lease_token = null, lease_until = null
    where ${evaluationLease(fire, token)}`);

export const promoteEvaluation = (
  db: LedgerDb,
  fire: ClaimedFire,
  token: string,
  at: Date,
  trigger: StoredTrigger
) =>
  db.transaction(async (tx) => {
    const { armedAt, revision, chainWorkId } = fire;
    if (armedAt === undefined || revision === undefined) {
      return;
    }
    const held = await tx.execute(sql`
      select id from ledger.fires where ${evaluationLease(fire, token)} for update`);
    if (held.rows.length === 0) {
      return;
    }
    const current = await holdCurrentTrigger(tx, fire, trigger);
    await tx.execute(sql`
      update ledger.fires set state = 'done', reason = ${current ? "semantic_matched" : "rule_changed"},
        settled_at = ${at}, lease_token = null, lease_until = null
      where ${evaluationLease(fire, token)}`);
    if (!current) {
      return;
    }
    let inserted = 0;
    for (const destination of destinationsOf(trigger.draft)) {
      inserted += (
        await tx.execute(
          insertEventFire(
            fire.orgId,
            {
              ...fire,
              armedAt,
              revision,
              destination,
              ...(chainWorkId === undefined ? {} : { chainWorkId }),
            },
            at
          )
        )
      ).rows.length;
    }
    if (inserted > 0) {
      await tx.execute(sql`select pg_notify(${FIRES_CHANNEL}, ${fire.orgId})`);
    }
  });

export const postponeEvaluation = (
  db: LedgerDb,
  fire: ClaimedFire,
  token: string,
  retryAt: Date,
  exhaustedAt?: Date
) =>
  db.execute(sql`
    update ledger.fires set reason = 'semantic_unavailable', lease_token = null,
      lease_until = ${exhaustedAt === undefined ? retryAt : null},
      settled_at = ${exhaustedAt ?? null},
      state = ${exhaustedAt === undefined ? "leased" : "failed"}
    where ${evaluationLease(fire, token)}`);
