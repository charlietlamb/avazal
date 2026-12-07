import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { OrganizationId } from "../../schema/ids";
import {
  activeGithubApp,
  lockGithubSources,
} from "../../sources/github/install/github-connections";
import { SourceKind } from "../../sources/source-kind";
import { microsOf } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select, selectOne, storeCall } from "../../store/store-call";
import {
  type NewSource,
  SecretsJson,
  type SourceRecord,
  SourceRow,
  summaryOf,
} from "./source-record";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const aadOf = (orgId: string, sourceId: string) =>
  `ledger.sources:${orgId}:${sourceId}`;

export const sealSecrets = (
  orgId: string,
  sourceId: string,
  secrets: NewSource["secrets"]
) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.seal(
      ledgerScope(orgId, sourceId),
      aadOf(orgId, sourceId),
      encoder.encode(Schema.encodeSync(SecretsJson)(secrets))
    )
  ).pipe(Effect.orDie);

export const openSecrets = (
  orgId: string,
  sourceId: string,
  sealed: Uint8Array
) =>
  Effect.flatMap(Cipher, (cipher) =>
    cipher.open(aadOf(orgId, sourceId), sealed)
  ).pipe(
    Effect.flatMap((bytes) =>
      Schema.decode(SecretsJson)(decoder.decode(bytes))
    ),
    Effect.orDie
  );

const RECEIVED = sql`(exists(select 1 from ledger.deliveries d
  where d.org_id = ledger.sources.org_id and d.source_id = ledger.sources.id)
  or exists(select 1 from ledger.source_targets t
  where t.org_id = ledger.sources.org_id and t.source_id = ledger.sources.id and t.state = 'recording'))`;

const publicSource = sql`kind = any(${textArray(SourceKind.literals)})`;

const SOURCE_COLUMNS = sql`ledger.sources.id, kind, name, enabled, mapping, created_by,
  ${microsOf(sql`created_at`)} as created_micros, ${RECEIVED} as received, private_to,
  sender_domain, sender_name, sender_logo`;

export const readSourceSummary = (
  db: LedgerReader,
  orgId: string,
  sourceId: string
) =>
  selectOne(
    db,
    SourceRow.pick("kind", "name", "enabled", "received"),
    sql`select kind, name, enabled, ${RECEIVED} as received
      from ledger.sources where org_id = ${orgId} and id = ${sourceId}`
  );

const recordOf = (orgId: string, row: typeof SourceRow.Type) =>
  Effect.map(
    row.secrets === null
      ? Effect.succeed([])
      : openSecrets(orgId, row.id, row.secrets),
    (secrets): SourceRecord => ({
      ...summaryOf(row),
      generation: row.generation,
      secrets,
    })
  );

export const readSource = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  includeInternal = false
) =>
  selectOne(
    db,
    SourceRow,
    sql`select ${SOURCE_COLUMNS}, generation, secrets from ledger.sources where org_id = ${orgId} and id = ${sourceId} and ${includeInternal ? sql`true` : publicSource}`
  ).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.succeedNone,
        onSome: (row) => Effect.asSome(recordOf(orgId, row)),
      })
    )
  );

export const listSources = (db: LedgerDb, orgId: string) =>
  select(
    db,
    SourceRow,
    sql`select ${SOURCE_COLUMNS}, generation, secrets from ledger.sources where org_id = ${orgId} order by created_at, id`
  ).pipe(
    Effect.flatMap((found) =>
      Effect.all(found.map((row) => recordOf(orgId, row)))
    )
  );

export const locateSource = (db: LedgerDb, sourceId: string) =>
  Effect.map(
    select(
      db,
      Schema.Struct({ org_id: OrganizationId }),
      sql`select org_id from ledger.sources where id = ${sourceId} limit 2`
    ),
    (rows) =>
      rows.length === 1 && rows[0] !== undefined
        ? Option.some(rows[0].org_id)
        : Option.none()
  );

export interface SourceQuota {
  readonly perKeyPerDay: number;
  readonly perOrg: number;
  readonly since: Date;
}

export const insertSource = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  source: NewSource,
  quota: SourceQuota,
  now: Date
) =>
  Effect.flatMap(
    source.secrets.length === 0
      ? Effect.succeed(null)
      : sealSecrets(orgId, sourceId, source.secrets),
    (secrets) =>
      storeCall(() =>
        db.transaction(async (tx) => {
          await lockGithubSources(tx, orgId);
          if (source.kind === "github") {
            const held = await tx.execute(
              sql`select 1 where ${activeGithubApp(orgId)}`
            );
            if (held.rows.length > 0) {
              return "github_app_active" as const;
            }
          }
          const { rows } = await tx.execute(sql`
            insert into ledger.sources (org_id, id, kind, name, secrets, mapping, created_by, granted_at, created_at)
            select ${orgId}, ${sourceId}, ${source.kind}, ${source.name}, ${secrets}, ${source.mapping === undefined ? null : JSON.stringify(source.mapping)}::jsonb, ${source.createdBy}, ${now}, ${now}
            where (select count(*) from ledger.sources where org_id = ${orgId}) < ${quota.perOrg}
              and (select count(*) from ledger.sources where org_id = ${orgId} and created_by = ${source.createdBy} and created_at > ${quota.since}) < ${quota.perKeyPerDay}
            returning id`);
          return rows.length > 0;
        })
      )
  );
