import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { LinkAssertion } from "../../../schema/link";
import type { LedgerReader, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf, select } from "../../../store/store-call";
import type { LinkEvent } from "../../extract/link-event";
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
  return {
    job,
    snapshot,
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

export const vanishedLinks = async (
  tx: LedgerTx,
  scope: Scope | undefined,
  found: readonly LinkAssertion[]
): Promise<LinkAssertion[]> => {
  if (scope === undefined) {
    return [];
  }
  const kept = new Set(found.map(keyOf));
  const standing = await standingLinks(tx, scope);
  return standing
    .filter(
      (row) =>
        !kept.has(keyOf(row)) &&
        (!row.method.startsWith(JUDGED) || scope.rejudged(row.to))
    )
    .map((row) =>
      retraction({
        from: row.from,
        to: row.to,
        rel: row.rel,
        tier: row.tier,
        confidence: row.confidence,
        method: row.method,
        op: "retract",
        linkerVersion: scope.job.linkerVersion,
        evidence: [],
      })
    );
};
