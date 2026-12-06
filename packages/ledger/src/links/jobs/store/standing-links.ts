import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { LinkAssertion } from "../../../schema/link";
import type { LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { rowsOf } from "../../../store/store-call";
import { LogRow } from "../../log-row";
import { LOG_COLUMNS } from "../../store/edge-projection";

const JUDGED = "judge-";

const retraction = Schema.decodeUnknownSync(LinkAssertion);

const standingLinks = async (
  tx: LedgerTx,
  orgId: string,
  eventIds: readonly string[]
) => {
  const { rows } = await tx.execute(sql`
    select * from (
      select distinct on (l.key) ${LOG_COLUMNS} from ledger.link_log l
      where l.org_id = ${orgId} and l.from_ref = any(${textArray(eventIds)})
        and l.decided_by is null and l.tier in ('extracted', 'inferred', 'auto')
      order by l.key, l.seq desc
    ) latest where latest.op = 'assert'`);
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
  scope: {
    readonly rejudged: (to: string) => boolean;
    readonly eventIds: readonly string[];
    readonly linkerVersion: string;
    readonly orgId: string;
  },
  found: readonly LinkAssertion[]
): Promise<LinkAssertion[]> => {
  const kept = new Set(found.map(keyOf));
  const standing = await standingLinks(tx, scope.orgId, scope.eventIds);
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
        op: "retract",
        tier: row.tier,
        confidence: row.confidence,
        method: row.method,
        linkerVersion: scope.linkerVersion,
        evidence: [],
      })
    );
};
