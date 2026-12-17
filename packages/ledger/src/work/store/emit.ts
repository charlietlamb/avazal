import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Schema } from "effect";
import { writeEvents } from "../../store/append-repository";
import { sealBody } from "../../store/event-body";
import { eventIdOf, logicalIdOf, versionHash } from "../../store/event-version";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import type { PreparedEvent } from "../../store/prepare-event";
import { yieldToLoop } from "../../store/yield-to-loop";
import type { Lifecycle } from "../types";
import { pendingJudgements } from "./pending";
import { type Run, txRows } from "./tx-rows";

const LEDGER_SOURCE = "src_ledger";
const PREPARE_BATCH_ROWS = 100;

export interface Emitter {
  readonly floor: number;
  readonly now: Date;
  readonly orgId: string;
  readonly run: Run;
}

const Logged = Schema.Struct({
  subject: Schema.String,
  type: Schema.String,
  total: Schema.Number,
});

const ordinals = async (
  tx: LedgerTx,
  orgId: string,
  events: readonly Lifecycle[]
) => {
  const counted = await txRows(
    tx,
    Logged,
    sql`select subject, type, count(*)::int as total from ledger.events
      where org_id = ${orgId} and source_id = ${LEDGER_SOURCE}
        and subject = any(${textArray([...new Set(events.map(({ workId }) => `work:${workId}`))])})
      group by subject, type`
  );
  const seen = new Map<string, number>(
    counted.map((row) => [`${row.type}:${row.subject}`, row.total] as const)
  );
  return events.map(({ type, workId }) => {
    const key = `avazal.work.${type}:work:${workId}`;
    const next = seen.get(key) ?? 0;
    seen.set(key, next + 1);
    return next;
  });
};

const prepare = async (
  { now, orgId, run }: Emitter,
  tx: LedgerTx,
  event: Lifecycle,
  ordinal: number
): Promise<PreparedEvent> => {
  const pending =
    event.type === "closed"
      ? {
          pendingJudgements: await pendingJudgements(
            tx,
            orgId,
            event.members ?? []
          ),
        }
      : {};
  const input = {
    type: `avazal.work.${event.type}`,
    subject: `work:${event.workId}`,
    title: `Work ${event.type}`,
    data: { ...event.data, ...pending },
  };
  const logicalId = logicalIdOf(
    LEDGER_SOURCE,
    `${input.type}:${event.workId}:${ordinal}`,
    input
  );
  const version = versionHash(input);
  const id = eventIdOf(orgId, logicalId, version);
  const keyScope = ledgerScope(orgId, LEDGER_SOURCE, undefined);
  return {
    id,
    logicalId,
    versionHash: version,
    keyScope,
    type: input.type,
    subject: input.subject,
    actor: null,
    occurredAt: now,
    receivedAt: now,
    timeSource: "received",
    body: await run(
      sealBody(keyScope, orgId, id, { title: input.title, data: input.data })
    ),
    searchTerms: [],
    refs: [],
    refTier: "verified",
    basis: "ledger",
    delivery: undefined,
    expects: undefined,
  };
};

export const emitLifecycle = async (
  emitter: Emitter,
  tx: LedgerTx,
  events: readonly Lifecycle[]
) => {
  if (events.length === 0) {
    return 0;
  }
  await tx.execute(
    sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at)
      values (${emitter.orgId}, ${LEDGER_SOURCE}, 'ledger', 'Ledger', 'ledger', now(), now()) on conflict do nothing`
  );
  const ordinalOf = await ordinals(tx, emitter.orgId, events);
  const prepared: PreparedEvent[] = [];
  for (const batch of Arr.chunksOf(events, PREPARE_BATCH_ROWS)) {
    if (prepared.length > 0) {
      await Effect.runPromise(yieldToLoop);
    }
    const offset = prepared.length;
    prepared.push(
      ...(await Promise.all(
        batch.map((event, index) =>
          prepare(emitter, tx, event, ordinalOf[offset + index] ?? 0)
        )
      ))
    );
  }
  const { seq } = await writeEvents(
    tx,
    emitter.floor,
    emitter.orgId,
    LEDGER_SOURCE,
    "live",
    prepared
  );
  return seq;
};
