import { type SQL, sql } from "drizzle-orm";

export const DEPLOY_SUFFIX = ":deploy";
export const EDIT_INFIX = ":edit:";

interface Erasable {
  readonly keyScope: SQL;
  readonly logicalId: SQL;
}

interface Eligible {
  readonly channel: SQL;
  readonly source: SQL;
}

export const coversMessage = (logicalId: SQL, key: SQL) =>
  sql`(${logicalId} = ${key} or ${logicalId} = ${key} || ${DEPLOY_SUFFIX} or starts_with(${logicalId}, ${key} || ${EDIT_INFIX}))`;

export const erasureCovers = (row: Erasable, eligible: Eligible) => sql`(
  (x.scope = 'message' and ${coversMessage(row.logicalId, sql`x.source_id || ':' || x.key`)})
  or (x.scope = 'source' and ${eligible.source})
  or (x.scope = 'channel' and ${row.keyScope} = 'ledger:' || x.org_id || ':' || x.source_id || ':' || x.key and ${eligible.channel})
)`;
