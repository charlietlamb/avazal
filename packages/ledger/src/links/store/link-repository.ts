import { sql } from "drizzle-orm";
import { linkLog } from "../../db/tables/link-log";
import type { LinkAssertion, LinkWritten } from "../../schema/link";
import { evidenceHash, linkKey } from "../../store/event-version";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { byteaArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { seqWrite } from "../../store/watermark";
import { LogRow } from "../log-row";
import { LOG_COLUMNS, projectPairs } from "./edge-projection";
import { signature, unrepeated, writtenOf } from "./log-append";
import { missingEvents } from "./missing-events";

interface Prepared {
  readonly assertion: LinkAssertion;
  readonly evidenceHash: Buffer;
  readonly key: Buffer;
}

const signatureOf = (
  row: Pick<
    LogRow,
    "op" | "tier" | "confidence" | "method" | "linkerVersion" | "decidedBy"
  >,
  hash: string
) =>
  signature(
    row.op,
    row.tier,
    Math.fround(row.confidence),
    row.method,
    row.linkerVersion,
    hash,
    row.decidedBy ?? null
  );

const latestOf = async (
  tx: LedgerTx,
  orgId: string,
  keys: readonly Buffer[]
) => {
  const { rows } = await tx.execute(sql`
    select distinct on (l.key) ${LOG_COLUMNS} from ledger.link_log l
    where l.org_id = ${orgId} and l.key = any(${byteaArray(keys)})
    order by l.key, l.seq desc`);
  return new Map(
    rowsOf(LogRow)(rows).map((row) => [
      row.key,
      signatureOf(row, row.evidenceHash),
    ])
  );
};

const logRows = async (
  tx: LedgerTx,
  orgId: string,
  fresh: readonly Prepared[]
) =>
  fresh.length === 0
    ? []
    : await tx
        .insert(linkLog)
        .values(
          fresh.map(({ assertion, key, evidenceHash: hash }) => ({
            orgId,
            key,
            op: assertion.op,
            fromRef: assertion.from,
            toRef: assertion.to,
            rel: assertion.rel,
            tier: assertion.tier,
            confidence: assertion.confidence,
            method: assertion.method,
            linkerVersion: assertion.linkerVersion,
            evidence: assertion.evidence,
            evidenceHash: hash,
            decidedBy: assertion.decidedBy ?? null,
          }))
        )
        .returning({ seq: linkLog.seq });

export const appendLinks = (
  db: LedgerDb,
  orgId: string,
  assertions: readonly LinkAssertion[]
) =>
  seqWrite<readonly LinkWritten[]>(db, orgId, async (tx) => {
    const missing = await missingEvents(
      tx,
      orgId,
      assertions.flatMap(({ evidence }) => evidence.map((item) => item.eventId))
    );
    const dangling = (assertion: LinkAssertion) =>
      assertion.evidence.some((item) => missing.has(item.eventId));
    const prepared = assertions
      .filter((assertion) => !dangling(assertion))
      .map(
        (assertion): Prepared => ({
          assertion,
          key: linkKey(assertion.from, assertion.to, assertion.rel),
          evidenceHash: evidenceHash(assertion.evidence),
        })
      );
    const hex = (item: Prepared) => item.key.toString("hex");
    const fresh = unrepeated(
      prepared,
      hex,
      (item) => signatureOf(item.assertion, item.evidenceHash.toString("hex")),
      await latestOf(
        tx,
        orgId,
        prepared.map((item) => item.key)
      )
    );
    const seqs = (await logRows(tx, orgId, fresh)).map((row) => row.seq);
    const seq = Math.max(0, ...seqs);
    if (seqs.length > 0) {
      await projectPairs(
        tx,
        orgId,
        fresh.map(({ assertion }) => [assertion.from, assertion.to] as const),
        seq
      );
    }
    const logged = writtenOf(
      prepared,
      new Map(fresh.map((item, index) => [item, seqs[index] ?? 0]))
    );
    const byAssertion = new Map(
      prepared.map((item, index) => [item.assertion, logged[index]])
    );
    return {
      seq,
      result: assertions.map(
        (assertion): LinkWritten =>
          byAssertion.get(assertion) ?? {
            _tag: "rejected",
            reason: "evidence_missing",
          }
      ),
    };
  });
