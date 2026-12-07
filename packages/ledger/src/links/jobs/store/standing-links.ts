import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { LinkAssertion } from "../../../schema/link";
import type { LedgerReader, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf, select } from "../../../store/store-call";
import { deletedSubjects, type LinkEvent } from "../../extract/link-event";
import { strongestJudged } from "../../judge/judged-pairs";
import { LogRow } from "../../log-row";
import { LOG_COLUMNS } from "../../store/edge-projection";
import type { LinkJob } from "../link-job";

const JUDGED = "judge-";

const retraction = Schema.decodeUnknownSync(LinkAssertion);

export interface Reading {
  readonly complete: boolean;
  readonly events: readonly LinkEvent[];
  readonly snapshot: number;
}

interface Scope {
  readonly erased: ReadonlySet<string>;
  readonly eventIds: readonly string[];
  readonly job: LinkJob;
  readonly rejudged: (to: string) => boolean;
  readonly snapshot: number;
}

export const scopeOf = (
  job: LinkJob,
  { complete, events, snapshot }: Reading,
  asked: ReadonlySet<string> | undefined
): Scope | undefined => {
  if (!complete) {
    return;
  }
  const deleted = deletedSubjects(events);
  return {
    job,
    snapshot,
    erased: new Set(
      events.filter(({ subject }) => deleted.has(subject)).map(({ id }) => id)
    ),
    eventIds: events.map(({ id }) => id),
    rejudged: (to) => asked?.has(to) === true,
  };
};

const latestStanding = (
  orgId: string,
  eventIds: readonly string[],
  snapshot: number
) => sql`
    select * from (
      select distinct on (l.key) ${LOG_COLUMNS} from ledger.link_log l
      where l.org_id = ${orgId} and l.from_ref = any(${textArray(eventIds)})
        and l.decided_by is null and l.tier in ('extracted', 'inferred', 'auto')
      order by l.key, l.seq desc
    ) latest where latest.op = 'assert' and latest.seq <= ${snapshot}`;

const standingLinks = async (tx: LedgerTx, scope: Scope) => {
  const { rows } = await tx.execute(
    latestStanding(scope.job.orgId, scope.eventIds, scope.snapshot)
  );
  return rowsOf(LogRow)(rows);
};

const Target = Schema.Struct({ to: Schema.String });

export const judgedTargets = (
  db: LedgerReader,
  orgId: string,
  { events, snapshot }: Reading
) =>
  select(
    db,
    Target,
    sql`select distinct s."to" from (${latestStanding(
      orgId,
      events.map(({ id }) => id),
      snapshot
    )}) s where s.method like ${`${JUDGED}%`}`
  ).pipe(Effect.map((rows) => new Set(rows.map(({ to }) => to))));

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
  const standing = await standingLinks(tx, scope);
  return standing.filter(
    (row) =>
      scope.erased.has(row.from) ||
      !(kept.has(keyOf(row)) || (isJudged(row) && !scope.rejudged(row.to)))
  );
};

const standingJudged = async (
  tx: LedgerTx,
  orgId: string,
  judged: readonly LinkAssertion[]
) => {
  if (judged.length === 0) {
    return [];
  }
  const { rows } = await tx.execute(
    latestStanding(
      orgId,
      [...new Set(judged.map(({ from }) => from))],
      Number.MAX_SAFE_INTEGER
    )
  );
  return rowsOf(LogRow)(rows).filter(isJudged);
};

export const settledLinks = async (
  tx: LedgerTx,
  job: LinkJob,
  scope: Scope | undefined,
  found: readonly LinkAssertion[]
): Promise<LinkAssertion[]> => {
  const vanished = await vanishedRows(tx, scope, found);
  const gone = new Set(vanished.map(keyOf));
  const judged = found.filter(isJudged);
  const standing = (await standingJudged(tx, job.orgId, judged)).filter(
    (row) => !gone.has(keyOf(row))
  );
  const fresh = new Set(judged.map(keyOf));
  const { kept, retracted } = strongestJudged(
    judged,
    standing.filter((row) => !fresh.has(keyOf(row)))
  );
  const dropped = new Set(
    judged.filter((link) => !kept.includes(link)).map(keyOf)
  );
  return [
    ...found.filter((link) => !isJudged(link)),
    ...kept,
    ...[
      ...vanished,
      ...retracted,
      ...standing.filter((row) => dropped.has(keyOf(row))),
    ].map(retractionOf(job.linkerVersion)),
  ];
};
