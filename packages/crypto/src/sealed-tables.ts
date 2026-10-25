import type { SearchQuery } from "@avazal/schema/search-query";
import { getTableColumns, type SQL, sql, type Table } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { Context, Effect, Layer, type Schema } from "effect";
import { indexTerms, lookupHash } from "./blind-index";
import { lookupMatch, termsMatch } from "./blind-sql";
import { KeyDestroyed } from "./errors";
import { Keyring } from "./keyring";
import type { KeyScope } from "./scope";
import { openBytes, type ScopeKeys, sealBytes } from "./scope-keys";
import type {
  CellSchemas,
  CellValues,
  Columns,
  SealedTable,
} from "./sealed-table";

type Row = Readonly<Record<string, unknown>>;

type LookupValues<T extends Table, L extends Columns<T>> = {
  readonly [K in L]: T["_"]["columns"][K]["_"]["notNull"] extends true
    ? Uint8Array
    : Uint8Array | null;
};

export type Sealed<
  T extends Table,
  C extends CellSchemas,
  L extends Columns<T>,
  W,
> = {
  readonly [K in keyof W]: K extends keyof C
    ? null extends W[K]
      ? Uint8Array | null
      : Uint8Array
    : W[K];
} & LookupValues<T, L> & {
    readonly searchTerms?: number[];
  };

export type Opened<C extends CellSchemas, R> = {
  readonly [K in keyof R]: K extends keyof C
    ? null extends R[K]
      ? Schema.Schema.Type<C[K]> | null
      : Schema.Schema.Type<C[K]>
    : R[K];
};

export interface SealedTablesShape {
  readonly lookup: <
    T extends Table,
    C extends CellSchemas,
    L extends Columns<T>,
  >(
    table: SealedTable<T, C, L>,
    column: L,
    scopeId: string,
    value: string
  ) => Effect.Effect<SQL>;
  readonly match: <
    T extends Table,
    C extends CellSchemas,
    L extends Columns<T>,
  >(
    table: SealedTable<T, C, L>,
    scopeId: string,
    query: SearchQuery,
    tags?: readonly string[]
  ) => Effect.Effect<SQL>;
  readonly open: <
    T extends Table,
    C extends CellSchemas,
    L extends Columns<T>,
    R extends Row,
  >(
    table: SealedTable<T, C, L>,
    rows: readonly R[]
  ) => Effect.Effect<Opened<C, R>[]>;
  readonly seal: <
    T extends Table,
    C extends CellSchemas,
    L extends Columns<T>,
    W extends Row,
  >(
    table: SealedTable<T, C, L>,
    rows: readonly W[]
  ) => Effect.Effect<Sealed<T, C, L, W>[]>;
}

export class SealedTables extends Context.Tag("@avazal/crypto/SealedTables")<
  SealedTables,
  SealedTablesShape
>() {}

const NOTHING = sql`false`;

const columnOf = (table: Table, column: string): PgColumn => {
  const found: Record<string, PgColumn> = getTableColumns(table);
  const definition = found[column];
  if (definition === undefined) {
    throw new Error(`no column ${column}`);
  }
  return definition;
};

const derived = <C extends CellSchemas>(
  spec: SealedTable<Table, C>,
  keys: ScopeKeys,
  row: Row,
  present: (cell: string) => boolean
) => {
  const cells = row as CellValues<C>;
  const out: Record<string, unknown> = {};
  const search = spec.search;
  if (search?.from.some(present)) {
    if (!search.from.every(present)) {
      throw new Error("search terms need every source cell in the same write");
    }
    out.searchTerms = indexTerms(
      keys,
      search.text(cells),
      search.tags?.(cells)
    );
  }
  for (const [column, lookup] of Object.entries(spec.lookups ?? {})) {
    if (lookup !== undefined && present(lookup.from)) {
      const value = lookup.value(cells);
      out[column] = value === null ? null : lookupHash(keys, value);
    }
  }
  return out;
};

const sealRow = <C extends CellSchemas>(
  spec: SealedTable<Table, C>,
  keys: ScopeKeys,
  row: Row
) => {
  const present = (cell: string) => row[cell] !== undefined;
  const out: Record<string, unknown> = {
    ...row,
    ...derived(spec, keys, row, present),
  };
  for (const [cell, codec] of Object.entries(spec.codecs)) {
    const value = row[cell];
    if (present(cell) && value !== null) {
      out[cell] = sealBytes(keys, spec.aad(cell, out), codec.toBytes(value));
    }
  }
  return out;
};

const openRow = <C extends CellSchemas>(
  spec: SealedTable<Table, C>,
  keys: ScopeKeys,
  row: Row
) => {
  const out: Record<string, unknown> = { ...row };
  for (const [cell, codec] of Object.entries(spec.codecs)) {
    const value = row[cell];
    if (value instanceof Uint8Array) {
      out[cell] = codec.fromBytes(openBytes(keys, spec.aad(cell, row), value));
    }
  }
  return out;
};

export const makeSealedTables = Effect.gen(function* () {
  const keyring = yield* Keyring;

  const keysFor = (scopes: Iterable<KeyScope>) =>
    Effect.forEach(
      new Set(scopes),
      (scope) =>
        keyring.forScope(scope).pipe(
          Effect.map((keys) => [scope, keys] as const),
          Effect.catchTag("KeyDestroyed", () =>
            Effect.succeed([scope, undefined] as const)
          ),
          Effect.orDie
        ),
      { concurrency: "unbounded" }
    ).pipe(Effect.map((entries) => new Map(entries)));

  const seal: SealedTablesShape["seal"] = (spec, rows) =>
    Effect.map(keysFor(rows.map(spec.scopeOf)), (loaded) =>
      rows.map((row) => {
        const keys = loaded.get(spec.scopeOf(row));
        if (keys === undefined) {
          throw new KeyDestroyed({ keyId: spec.scopeOf(row) });
        }
        return sealRow(spec, keys, row) as Sealed<
          typeof spec.table,
          typeof spec.cells,
          Columns<typeof spec.table>,
          typeof row
        >;
      })
    ).pipe(Effect.withSpan("SealedTables.seal"));

  const open: SealedTablesShape["open"] = (spec, rows) =>
    Effect.map(keysFor(rows.map(spec.scopeOf)), (loaded) =>
      rows.flatMap((row) => {
        const keys = loaded.get(spec.scopeOf(row));
        if (keys === undefined) {
          return [];
        }
        try {
          return [
            openRow(spec, keys, row) as Opened<typeof spec.cells, typeof row>,
          ];
        } catch (error) {
          if (error instanceof KeyDestroyed) {
            return [];
          }
          throw error;
        }
      })
    ).pipe(Effect.withSpan("SealedTables.open"));

  const withKeys = (
    scope: KeyScope,
    use: (keys: ScopeKeys) => SQL | undefined
  ) =>
    Effect.map(keysFor([scope]), (loaded) => {
      const keys = loaded.get(scope);
      return (keys === undefined ? undefined : use(keys)) ?? NOTHING;
    });

  return SealedTables.of({
    seal,
    open,
    match: (spec, scopeId, query, tags) =>
      withKeys(spec.scope[1](scopeId), (keys) =>
        termsMatch(keys, columnOf(spec.table, "searchTerms"), query, tags)
      ),
    lookup: (spec, column, scopeId, value) =>
      withKeys(spec.scope[1](scopeId), (keys) =>
        lookupMatch(keys, columnOf(spec.table, column), value)
      ),
  });
});

export const SealedTablesLive = Layer.effect(SealedTables, makeSealedTables);
