import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { LinkAssertion } from "../../../schema/link";
import type { LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf } from "../../../store/store-call";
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
  current: readonly LinkEvent[],
  asked: ReadonlySet<string> | undefined
): Scope | undefined => {
  if (!complete) {
    return;
  }
  const revised = current.length !== events.length;
  return {
    job,
    snapshot,
    eventIds: events.map(({ id }) => id),
    rejudged: (to) => asked !== undefined && (revised || asked.has(to)),
  };
};

const standingLinks = async (tx: LedgerTx, scope: Scope) => {
  const { rows } = await tx.execute(sql`
    select * from (
      select distinct on (l.key) ${LOG_COLUMNS} from ledger.link_log l
      where l.org_id = ${scope.job.orgId} and l.from_ref = any(${textArray(scope.eventIds)})
        and l.decided_by is null and l.tier in ('extracted', 'inferred', 'auto')
      order by l.key, l.seq desc
    ) latest where latest.op = 'assert' and latest.seq <= ${scope.snapshot}`);
  return rowsOf(LogRow)(rows);
};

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
