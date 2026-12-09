import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { LinkAssertion } from "../../../schema/link";
import { Nullable } from "../../../store/event-columns";
import type { LedgerReader, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf, select } from "../../../store/store-call";
import { SLACK_CHANNEL_REPLY } from "../../../store/visible";
import type { LinkEvent } from "../../extract/link-event";
import { type Asked, pairKey, settledJudged } from "../../judge/judged-pairs";
import { LogRow } from "../../log-row";
import { LOG_COLUMNS } from "../../store/edge-projection";
import type { LinkJob } from "../link-job";

const JUDGED = "judge-";

const retraction = Schema.decodeUnknownSync(LinkAssertion);

export interface Reading {
  readonly complete: boolean;
  readonly erased: readonly string[];
  readonly events: readonly LinkEvent[];
  readonly snapshot: number;
}

interface Scope {
  readonly erased: ReadonlySet<string>;
  readonly eventIds: readonly string[];
  readonly job: LinkJob;
  readonly snapshot: number;
}

export const scopeOf = (
  job: LinkJob,
  { complete, erased, events, snapshot }: Reading
): Scope | undefined => {
  if (!complete) {
    return;
  }
  return {
    job,
    snapshot,
    erased: new Set(erased),
    eventIds: [...new Set([...events.map(({ id }) => id), ...erased])],
  };
};

const latestStanding = (
  orgId: string,
  eventIds: readonly string[],
  snapshot: number
) => sql`
    select * from (
      select distinct on (l.key) ${LOG_COLUMNS}, l.evidence->0->>'eventId' as decider
      from ledger.link_log l
      where l.org_id = ${orgId} and l.from_ref = any(${textArray(eventIds)})
        and l.decided_by is null and l.tier in ('extracted', 'inferred', 'auto')
        and l.method <> ${SLACK_CHANNEL_REPLY}
      order by l.key, l.seq desc
    ) latest where latest.op = 'assert' and latest.seq <= ${snapshot}`;

const StandingRow = Schema.Struct({
  ...LogRow.fields,
  decider: Nullable(Schema.String),
});

const standingRows = async (
  tx: LedgerTx,
  orgId: string,
  eventIds: readonly string[],
  snapshot: number
) => {
  const { rows } = await tx.execute(latestStanding(orgId, eventIds, snapshot));
  return rowsOf(StandingRow)(rows);
};

const Pair = Schema.Struct({ from: Schema.String, to: Schema.String });

export const judgedStanding = (
  db: LedgerReader,
  orgId: string,
  { events, snapshot }: Reading
) =>
  select(
    db,
    Pair,
    sql`select distinct s."from", s."to" from (${latestStanding(
      orgId,
      events.map(({ id }) => id),
      snapshot
    )}) s where s.method like ${`${JUDGED}%`}`
  );

const keyOf = ({
  from,
  to,
  rel,
}: {
  readonly from: string;
  readonly rel: string;
  readonly to: string;
}) => `${from}|${rel}|${to}`;

const isJudged = ({ method }: { readonly method: string }) =>
  method.startsWith(JUDGED);

const retractionOf = (linkerVersion: string) => (row: LogRow) =>
  retraction({
    from: row.from,
    to: row.to,
    rel: row.rel,
    tier: row.tier,
    confidence: row.confidence,
    method: row.method,
    op: "retract",
    linkerVersion,
    evidence: [],
  });

const vanishedRows = async (
  tx: LedgerTx,
  scope: Scope | undefined,
  found: readonly LinkAssertion[]
) => {
  if (scope === undefined) {
    return [];
  }
  const kept = new Set(found.map(keyOf));
  const standing = await standingRows(
    tx,
    scope.job.orgId,
    scope.eventIds,
    scope.snapshot
  );
  return standing.filter(
    (row) =>
      scope.erased.has(row.from) || !(kept.has(keyOf(row)) || isJudged(row))
  );
};

const judgedRows = async (
  tx: LedgerTx,
  orgId: string,
  pairs: ReadonlySet<string>
) => {
  if (pairs.size === 0) {
    return [];
  }
  const froms = [...pairs].map((pair) => pair.slice(0, pair.indexOf("|")));
  const rows = await standingRows(
    tx,
    orgId,
    [...new Set(froms)],
    Number.MAX_SAFE_INTEGER
  );
  return rows.filter((row) => isJudged(row) && pairs.has(pairKey(row)));
};

const NOT_ASKED: Asked = { asked: new Set(), gone: new Set(), decider: "" };

export const settledLinks = async (
  tx: LedgerTx,
  job: LinkJob,
  scope: Scope | undefined,
  found: readonly LinkAssertion[],
  asked: Asked = NOT_ASKED
): Promise<LinkAssertion[]> => {
  const judged = found.filter(isJudged);
  const pairs = new Set([
    ...judged.map(pairKey),
    ...asked.asked,
    ...asked.gone,
  ]);
  const { kept, retracted } = settledJudged(
    judged,
    await judgedRows(tx, job.orgId, pairs),
    asked
  );
  const vanished = await vanishedRows(tx, scope, found);
  const gone = new Set(vanished.map(keyOf));
  return [
    ...found.filter((link) => !isJudged(link)),
    ...kept,
    ...[...vanished, ...retracted.filter((row) => !gone.has(keyOf(row)))].map(
      retractionOf(job.linkerVersion)
    ),
  ];
};
