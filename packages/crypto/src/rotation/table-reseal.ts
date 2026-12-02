import type { Database } from "@avazal/db/client";
import {
  and,
  eq,
  getTableColumns,
  isNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { Clock, Effect } from "effect";
import { LOOKUP_KEY_ID_OFFSET } from "../blind/blind-index";
import {
  type DataKeyId,
  KEY_ID_BYTES,
  keyIdBytes,
} from "../keys/data-keys/data-key-id";
import type { KeyScope } from "../scopes/scope";
import type { ScopeKeys } from "../scopes/scope-keys";
import { ENVELOPE_KEY_ID_OFFSET } from "../sealing/envelope";
import { scopeIdOf } from "../sealing/sealed-registry";
import { openRow, sealRow } from "../sealing/sealed-row";
import { type AnySealedTable, columnOf } from "../sealing/sealed-table";

type Db = Database["Type"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Row = Record<string, unknown>;

const keyIdAt = (column: PgColumn, offset: number, keyId: DataKeyId) =>
  sql`substring(${column} from ${sql.raw(String(offset + 1))} for ${sql.raw(
    String(KEY_ID_BYTES)
  )}) = decode(${keyIdBytes(keyId).toString("hex")}, 'hex')`;

const lookupColumns = (spec: AnySealedTable) => Object.keys(spec.lookups ?? {});

const onKey = (spec: AnySealedTable, keyId: DataKeyId): SQL | undefined =>
  or(
    ...Object.keys(spec.cells).map((cell) =>
      keyIdAt(columnOf(spec.table, cell), ENVELOPE_KEY_ID_OFFSET, keyId)
    ),
    ...lookupColumns(spec).map((column) =>
      keyIdAt(columnOf(spec.table, column), LOOKUP_KEY_ID_OFFSET, keyId)
    )
  );

const inScope = (spec: AnySealedTable, scope: KeyScope): SQL | undefined => {
  const columns: Readonly<Record<string, PgColumn>> = getTableColumns(
    spec.table
  );
  const column = columns[spec.scope[0]];
  return column === undefined ? undefined : eq(column, scopeIdOf(scope));
};

const rowsOnKey = (spec: AnySealedTable, scope: KeyScope, keyId: DataKeyId) =>
  and(inScope(spec, scope), onKey(spec, keyId));

const byRowId = (spec: AnySealedTable, row: Row) =>
  and(
    ...spec.rowId.map((prop) =>
      row[prop] === null
        ? isNull(columnOf(spec.table, prop))
        : eq(columnOf(spec.table, prop), row[prop])
    )
  );

const writtenProps = (spec: AnySealedTable) => [
  ...Object.keys(spec.cells),
  ...(spec.search === undefined ? [] : ["searchTerms"]),
  ...lookupColumns(spec),
];

const rowIdMoves = (spec: AnySealedTable) =>
  spec.rowId.some((prop) => lookupColumns(spec).includes(prop));

const writeRow = async (
  tx: Tx,
  spec: AnySealedTable,
  stored: Row,
  resealed: Row
) => {
  if (rowIdMoves(spec)) {
    const [taken] = await tx
      .select({ one: sql`1` })
      .from(spec.table)
      .where(byRowId(spec, resealed))
      .limit(1);
    if (taken !== undefined) {
      await tx.delete(spec.table).where(byRowId(spec, stored));
      return;
    }
  }
  await tx
    .update(spec.table)
    .set(
      Object.fromEntries(
        writtenProps(spec).map((prop) => [prop, resealed[prop]])
      )
    )
    .where(byRowId(spec, stored));
};

const orDie = <A>(work: () => Promise<A>) =>
  Effect.tryPromise({ try: work, catch: (cause) => cause }).pipe(Effect.orDie);

export const resealBatch = (
  db: Db,
  spec: AnySealedTable,
  keys: ScopeKeys,
  keyId: DataKeyId,
  limit: number
): Effect.Effect<number> =>
  Effect.gen(function* () {
    const clock = yield* Clock.clockWith(Effect.succeed);
    return yield* orDie(() =>
      db.transaction(async (tx) => {
        const stored: Row[] = await tx
          .select()
          .from(spec.table)
          .where(
            and(
              rowsOnKey(spec, keys.scope, keyId),
              spec.readable?.where(clock.unsafeCurrentTimeMillis())
            )
          )
          .limit(limit)
          .for("update", { skipLocked: true });
        let written = 0;
        for (const row of stored) {
          if (
            spec.readable?.canOpen(row, clock.unsafeCurrentTimeMillis()) ===
            false
          ) {
            continue;
          }
          const scoped = { ...row, [spec.scope[0]]: scopeIdOf(keys.scope) };
          const resealed = sealRow(spec, keys, openRow(spec, keys, scoped));
          await writeRow(tx, spec, row, resealed);
          written += 1;
        }
        return written;
      })
    );
  }).pipe(Effect.withSpan("TableReseal.resealBatch"));

export const referencesKey = (
  db: Db,
  spec: AnySealedTable,
  scope: KeyScope,
  keyId: DataKeyId
): Effect.Effect<boolean> =>
  orDie(() =>
    db
      .select({ one: sql`1` })
      .from(spec.table)
      .where(rowsOnKey(spec, scope, keyId))
      .limit(1)
  ).pipe(
    Effect.map(([found]) => found !== undefined),
    Effect.withSpan("TableReseal.referencesKey")
  );

export const sampleRows = (
  db: Db,
  spec: AnySealedTable,
  scope: KeyScope,
  keyIds: readonly DataKeyId[],
  limit: number,
  now: number
): Promise<Row[]> =>
  db
    .select()
    .from(spec.table)
    .where(
      and(
        inScope(spec, scope),
        or(...keyIds.map((id) => onKey(spec, id))),
        spec.readable?.where(now)
      )
    )
    .limit(limit);
