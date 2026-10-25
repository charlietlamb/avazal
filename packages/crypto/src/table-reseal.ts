import type { Database } from "@avazal/db/client";
import { and, eq, getTableColumns, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { type DataKeyId, keyIdBytes } from "./data-key-id";
import type { KeyScope } from "./scope";
import type { ScopeKeys } from "./scope-keys";
import { scopeIdOf } from "./sealed-registry";
import { openRow, sealRow } from "./sealed-row";
import type { AnySealedTable } from "./sealed-table";

type Db = Database["Type"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Row = Record<string, unknown>;

const ENVELOPE_KEY_AT = 2;
const LOOKUP_KEY_AT = 1;
const KEY_ID_LENGTH = 16;

const columnsOf = (spec: AnySealedTable): Readonly<Record<string, PgColumn>> =>
  getTableColumns(spec.table);

const columnOf = (spec: AnySealedTable, prop: string): PgColumn => {
  const column = columnsOf(spec)[prop];
  if (column === undefined) {
    throw new Error(`${spec.name} has no column ${prop}`);
  }
  return column;
};

const keyIdAt = (column: PgColumn, at: number, keyId: DataKeyId) =>
  sql`substring(${column} from ${sql.raw(String(at))} for ${sql.raw(
    String(KEY_ID_LENGTH)
  )}) = decode(${keyIdBytes(keyId).toString("hex")}, 'hex')`;

const lookupColumns = (spec: AnySealedTable) => Object.keys(spec.lookups ?? {});

const onKey = (spec: AnySealedTable, keyId: DataKeyId): SQL | undefined =>
  or(
    ...Object.keys(spec.cells).map((cell) =>
      keyIdAt(columnOf(spec, cell), ENVELOPE_KEY_AT, keyId)
    ),
    ...lookupColumns(spec).map((column) =>
      keyIdAt(columnOf(spec, column), LOOKUP_KEY_AT, keyId)
    )
  );

const inScope = (spec: AnySealedTable, scope: KeyScope): SQL | undefined => {
  const column = columnsOf(spec)[spec.scope[0]];
  return column === undefined ? undefined : eq(column, scopeIdOf(scope));
};

const rowsOnKey = (spec: AnySealedTable, scope: KeyScope, keyId: DataKeyId) =>
  and(inScope(spec, scope), onKey(spec, keyId));

const byRowId = (spec: AnySealedTable, row: Row) =>
  and(...spec.rowId.map((prop) => eq(columnOf(spec, prop), row[prop])));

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

export const resealBatch = (
  db: Db,
  spec: AnySealedTable,
  keys: ScopeKeys,
  keyId: DataKeyId,
  limit: number
): Promise<number> =>
  db.transaction(async (tx) => {
    const stored: Row[] = await tx
      .select()
      .from(spec.table)
      .where(rowsOnKey(spec, keys.scope, keyId))
      .limit(limit)
      .for("update", { skipLocked: true });
    for (const row of stored) {
      const scoped = { ...row, [spec.scope[0]]: scopeIdOf(keys.scope) };
      const resealed = sealRow(spec, keys, openRow(spec, keys, scoped));
      await writeRow(tx, spec, row, resealed);
    }
    return stored.length;
  });

export const referencesKey = async (
  db: Db,
  spec: AnySealedTable,
  scope: KeyScope,
  keyId: DataKeyId
): Promise<boolean> => {
  const [found] = await db
    .select({ one: sql`1` })
    .from(spec.table)
    .where(rowsOnKey(spec, scope, keyId))
    .limit(1);
  return found !== undefined;
};

export const sampleRows = (
  db: Db,
  spec: AnySealedTable,
  scope: KeyScope,
  keyIds: readonly DataKeyId[],
  limit: number
): Promise<Row[]> =>
  db
    .select()
    .from(spec.table)
    .where(
      and(inScope(spec, scope), or(...keyIds.map((id) => onKey(spec, id))))
    )
    .limit(limit);
