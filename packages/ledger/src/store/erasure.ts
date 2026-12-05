import { type SQL, sql } from "drizzle-orm";

interface Erasable {
  readonly keyScope: SQL;
  readonly logicalId: SQL;
}

interface Eligible {
  readonly channel: SQL;
  readonly source: SQL;
}

export const throughChannelGeneration = (
  scope: SQL,
  legacyScope: SQL,
  generation: SQL
) => sql`(starts_with(${scope}, ${legacyScope} || ':')
  and substring(${scope} from length(${legacyScope}) + 2 for char_length(${scope}))
    ~ '^[1-9][0-9]{0,9}$'
  and substring(split_part(${scope}, ':', 5) from '^[1-9][0-9]{0,9}$')::bigint <= ${generation})`;

const channelScope = sql`('ledger:' || x.org_id || ':' || x.source_id || ':' || x.key)`;

const messageKey = sql`x.source_id || ':' || x.key`;

export const erasureCovers = (row: Erasable, eligible: Eligible) => sql`(
  (x.scope = 'message' and (${row.logicalId} = ${messageKey} or starts_with(${row.logicalId}, ${messageKey} || ':edit:')))
  or (x.scope = 'source' and ${eligible.source})
  or (x.scope = 'channel' and (
    (${row.keyScope} = ${channelScope} and ${eligible.channel})
    or ${throughChannelGeneration(row.keyScope, channelScope, sql`x.generation`)}
  ))
)`;
