import { type SQL, sql } from "drizzle-orm";
import { type DateTime, Option, Schema } from "effect";
import { VerifiedKey } from "../../schema/key-errors";
import { ApiKey, type KeyKind, MAX_KEYS } from "../../schema/keys";
import { Nullable } from "../event-columns";
import type { LedgerDb } from "../ledger-db";
import { textArray } from "../pg-array";
import { rowsOf, select, selectOne, storeCall } from "../store-call";

const KeyRow = Schema.Struct({
  ...ApiKey.fields,
  expiresAt: Nullable(Schema.DateTimeUtc),
  lastUsedAt: Nullable(Schema.DateTimeUtc),
});

const iso = (column: string) => sql.raw(`to_json(${column}) #>> '{}'`);

const columns = sql`id, name, prefix, scopes,
  ${iso("created_at")} as "createdAt", ${iso("expires_at")} as "expiresAt", ${iso("last_used_at")} as "lastUsedAt"`;

export interface NewKey {
  readonly createdAt: DateTime.Utc;
  readonly createdBy: string;
  readonly expiresAt: DateTime.Utc | undefined;
  readonly hash: Buffer;
  readonly id: string;
  readonly kind: KeyKind;
  readonly name: string;
  readonly orgId: string;
  readonly prefix: string;
  readonly scopes: readonly string[];
}

const instant = (value: DateTime.Utc | undefined): SQL =>
  value === undefined
    ? sql`null`
    : sql`${new Date(value.epochMillis).toISOString()}::timestamptz`;

export const insertKey = (db: LedgerDb, key: NewKey) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      if (key.kind === "api") {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`keys:${key.orgId}:${key.createdBy}`}, 0))`
        );
      }
      const { rows } = await tx.execute(
        sql`insert into ledger.keys (org_id, id, kind, name, prefix, hash, scopes, created_by, created_at, expires_at)
          select ${key.orgId}, ${key.id}, ${key.kind}, ${key.name}, ${key.prefix}, ${key.hash}, ${textArray(key.scopes)},
            ${key.createdBy}, ${instant(key.createdAt)}, ${instant(key.expiresAt)}
          where ${key.kind} <> 'api' or (select count(*) from ledger.keys
            where org_id = ${key.orgId} and created_by = ${key.createdBy} and kind = 'api' and revoked_at is null) < ${MAX_KEYS}
          returning ${columns}`
      );
      return Option.fromNullable(rowsOf(KeyRow)(rows)[0] as ApiKey | undefined);
    })
  );

export const listKeys = (db: LedgerDb, orgId: string, createdBy: string) =>
  select(
    db,
    KeyRow,
    sql`select ${columns} from ledger.keys
      where org_id = ${orgId} and created_by = ${createdBy} and kind = 'api' and revoked_at is null
      order by created_at desc, id desc limit ${MAX_KEYS}`
  );

export const revokeKey = (
  db: LedgerDb,
  orgId: string,
  createdBy: string,
  id: string,
  now: DateTime.Utc
) =>
  selectOne(
    db,
    KeyRow,
    sql`update ledger.keys set revoked_at = ${instant(now)}
      where org_id = ${orgId} and id = ${id} and created_by = ${createdBy} and kind = 'api' and revoked_at is null
      returning ${columns}`
  );

export const touchKey = (db: LedgerDb, hash: Buffer, now: DateTime.Utc) =>
  selectOne(
    db,
    VerifiedKey,
    sql`update ledger.keys set last_used_at = ${instant(now)}
      where hash = ${hash} and revoked_at is null and (expires_at is null or expires_at > ${instant(now)})
      returning org_id as "orgId", id, kind, scopes, created_by as "createdBy", ${iso("created_at")} as "createdAt"`
  );
