import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { sql } from "drizzle-orm";
import { insertFresh } from "../../store/append-repository";
import { sealBody } from "../../store/event-body";
import { eventIdOf, logicalIdOf, versionHash } from "../../store/event-version";
import type { LedgerTx } from "../../store/ledger-db";
import type { PreparedEvent } from "../../store/prepare-event";
import { pendingJudgements } from "./pending";
import type { Run } from "./tx-rows";
import type { Lifecycle } from "../types";

const LEDGER_SOURCE = "src_ledger";

export interface Emitter {
  readonly floor: number;
  readonly now: Date;
  readonly orgId: string;
  readonly run: Run;
}

const prepare = async (
  { floor, now, orgId, run }: Emitter,
  tx: LedgerTx,
  event: Lifecycle,
  index: number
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
    `${input.type}:${event.workId}:${floor}:${index}`,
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
    sql`insert into ledger.sources (org_id, id, kind, granted_at, created_at)
      values (${emitter.orgId}, ${LEDGER_SOURCE}, 'ledger', now(), now()) on conflict do nothing`
  );
  const prepared = await Promise.all(
    events.map((event, index) => prepare(emitter, tx, event, index))
  );
  const { watermark } = await insertFresh(
    tx,
    emitter.orgId,
    LEDGER_SOURCE,
    "live",
    prepared,
    prepared
  );
  return watermark;
};
