import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { identities } from "../../db/tables/identities";
import { identityLog } from "../../db/tables/identity-log";
import { IdentityRow } from "../../identity/identity-row";
import {
  type CurrentIdentity,
  identityView,
} from "../../identity/identity-view";
import { ActorKey } from "../../schema/envelope";
import type { IdentityAssertion } from "../../schema/identity";
import type { LogWritten } from "../../schema/link";
import type { PeopleMerge } from "../../schema/people-list";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { seqWrite } from "../../store/watermark";
import { freshness, signature, writtenOf } from "./log-append";

const LOG_COLUMNS = sql`seq, actor, person_id as "personId", op, tier, confidence, method, decided_by as "decidedBy"`;

const Projected = Schema.Struct({
  actor: Schema.String,
  personId: Schema.String,
  tier: Schema.String,
  confidence: Schema.Number,
  applied: Schema.Boolean,
});
type Projected = typeof Projected.Type;

const joinKey = (row: { actor: string; personId: string }) =>
  signature(row.actor, row.personId);

const projectedKey = (row: Projected) =>
  signature(row.actor, row.personId, row.tier, row.confidence, row.applied);

const signatureOf = (row: Omit<IdentityRow, "seq" | "actor" | "personId">) =>
  signature(
    row.op,
    row.tier,
    Math.fround(row.confidence),
    row.method,
    row.decidedBy ?? null
  );

const logOf = async (
  tx: LedgerTx,
  orgId: string,
  actors: readonly string[]
) => {
  const { rows } = await tx.execute(sql`
    select ${LOG_COLUMNS} from ledger.identity_log
    where org_id = ${orgId} and actor = any(${textArray(actors)})`);
  return rowsOf(IdentityRow)(rows);
};

const projectionOf = (actor: string, view: CurrentIdentity): Projected => ({
  actor,
  ...view,
});

const project = async (
  tx: LedgerTx,
  orgId: string,
  actors: readonly string[],
  seq: number
) => {
  const byActor = Map.groupBy(
    await logOf(tx, orgId, actors),
    (row) => row.actor
  );
  const next = [...byActor].flatMap(([actor, rows]) =>
    identityView(rows).map((view) => projectionOf(actor, view))
  );
  const { rows } = await tx.execute(sql`
    select actor, person_id as "personId", tier, confidence, applied from ledger.identities
    where org_id = ${orgId} and actor = any(${textArray(actors)}) and until_seq is null`);
  const current = rowsOf(Projected)(rows);
  const wanted = new Set(next.map(projectedKey));
  const held = new Set(current.map(projectedKey));
  const stale = current.filter((row) => !wanted.has(projectedKey(row)));
  const opened = next.filter((row) => !held.has(projectedKey(row)));
  await tx.execute(sql`
    update ledger.identities i set until_seq = ${seq}
    from unnest(${textArray(stale.map((row) => row.actor))}, ${textArray(stale.map((row) => row.personId))}) as s(actor, person_id)
    where i.org_id = ${orgId} and i.actor = s.actor and i.person_id = s.person_id and i.until_seq is null`);
  if (opened.length > 0) {
    await tx
      .insert(identities)
      .values(opened.map((row) => ({ ...row, orgId, seq })));
  }
};

const appendWithin = async (
  tx: LedgerTx,
  orgId: string,
  assertions: readonly IdentityAssertion[]
) => {
  const actors = [...new Set(assertions.map((row) => row.actor))];
  const latest = new Map(
    [...Map.groupBy(await logOf(tx, orgId, actors), joinKey).entries()].map(
      ([key, rows]) => [
        key,
        signatureOf(
          rows.reduce((best, row) => (row.seq > best.seq ? row : best))
        ),
      ]
    )
  );
  const isFresh = freshness(assertions, joinKey, signatureOf, latest);
  const fresh = assertions.filter((_, index) => isFresh[index]);
  const logged =
    fresh.length === 0
      ? []
      : await tx
          .insert(identityLog)
          .values(
            fresh.map((row) => ({
              ...row,
              orgId,
              decidedBy: row.decidedBy ?? null,
            }))
          )
          .returning({ seq: identityLog.seq });
  const seqs = logged.map((row) => row.seq);
  const seq = Math.max(0, ...seqs);
  if (seqs.length > 0) {
    await project(tx, orgId, actors, seq);
  }
  return {
    seq,
    result: writtenOf(isFresh, seqs),
  };
};

export const appendIdentities = (
  db: LedgerDb,
  orgId: string,
  assertions: readonly IdentityAssertion[]
) =>
  seqWrite<readonly LogWritten[]>(db, orgId, (tx) =>
    appendWithin(tx, orgId, assertions)
  );

const Applied = Schema.Struct({ actor: ActorKey });

export const mergeIdentities = (
  db: LedgerDb,
  orgId: string,
  { from, into }: PeopleMerge,
  decision: Pick<IdentityAssertion, "method" | "decidedBy">
) =>
  seqWrite<number>(db, orgId, async (tx) => {
    const { rows } = await tx.execute(sql`
      select actor from ledger.identities
      where org_id = ${orgId} and person_id = ${from} and applied and until_seq is null`);
    const actors = rowsOf(Applied)(rows).map(({ actor }) => actor);
    const { seq } = await appendWithin(
      tx,
      orgId,
      actors.flatMap((actor) =>
        (
          [
            [from, "rejected"],
            [into, "confirmed"],
          ] as const
        ).map(
          ([personId, tier]): IdentityAssertion => ({
            ...decision,
            actor,
            personId,
            tier,
            op: "assert",
            confidence: 1,
          })
        )
      )
    );
    return { seq, result: actors.length };
  });
