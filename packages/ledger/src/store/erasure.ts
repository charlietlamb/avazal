import { type SQL, sql } from "drizzle-orm";

interface Erasable {
  readonly keyScope: SQL;
  readonly logicalId: SQL;
}

interface Eligible {
  readonly channel: SQL;
  readonly source: SQL;
}

const messageKey = sql`x.source_id || ':' || x.key`;

export const erasureCovers = (row: Erasable, eligible: Eligible) => sql`(
  (x.scope = 'message' and (${row.logicalId} = ${messageKey} or ${row.logicalId} = ${messageKey} || ':deploy' or starts_with(${row.logicalId}, ${messageKey} || ':edit:')))
  or (x.scope = 'source' and ${eligible.source})
  or (x.scope = 'channel' and ${row.keyScope} = 'ledger:' || x.org_id || ':' || x.source_id || ':' || x.key and ${eligible.channel})
)`;
