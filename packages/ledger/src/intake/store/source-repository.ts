import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { OrganizationId } from "../../schema/ids";
import type { LedgerDb } from "../../store/ledger-db";
import { select, selectOne, storeCall } from "../../store/store-call";
import {
  type NewSource,
  SecretsJson,
  type SourceRecord,
  SourceRow,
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

export const readSource = (db: LedgerDb, orgId: string, sourceId: string) =>
  selectOne(
    db,
    SourceRow,
    sql`select id, kind, name, enabled, generation, secrets, mapping from ledger.sources where org_id = ${orgId} and id = ${sourceId}`
  ).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.succeedNone,
        onSome: (row) =>
          Effect.map(
            row.secrets === null
              ? Effect.succeed([])
              : openSecrets(orgId, row.id, row.secrets),
            (secrets): Option.Option<SourceRecord> =>
              Option.some({
                ...row,
                mapping: row.mapping ?? undefined,
                secrets,
              })
          ),
      })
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
          await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext(${`ledger.sources:${orgId}`}))`
          );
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
