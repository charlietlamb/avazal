import type { SearchQuery } from "@avazal/schema/search-query";
import type { SQL, Table } from "drizzle-orm";
import { Effect, Runtime } from "effect";
import type { CellSchemas, Columns, SealedTable } from "./sealed-table";
import { type Opened, type Sealed, SealedTables } from "./sealed-tables";

type Row = Readonly<Record<string, unknown>>;

export interface SealedTablesAsync {
  readonly lookup: <
    T extends Table,
    C extends CellSchemas,
    L extends Columns<T>,
  >(
    table: SealedTable<T, C, L>,
    column: L,
    scopeId: string,
    value: string
  ) => Promise<SQL>;
  readonly match: <
    T extends Table,
    C extends CellSchemas,
    L extends Columns<T>,
  >(
    table: SealedTable<T, C, L>,
    scopeId: string,
    query: SearchQuery,
    tags?: readonly string[]
  ) => Promise<SQL>;
  readonly open: <
    T extends Table,
    C extends CellSchemas,
    L extends Columns<T>,
    R extends Row,
  >(
    table: SealedTable<T, C, L>,
    rows: readonly R[]
  ) => Promise<Opened<C, R>[]>;
  readonly seal: <
    T extends Table,
    C extends CellSchemas,
    L extends Columns<T>,
    W extends Row,
  >(
    table: SealedTable<T, C, L>,
    rows: readonly W[]
  ) => Promise<Sealed<T, C, L, W>[]>;
}

export const sealedTablesAsync: Effect.Effect<
  SealedTablesAsync,
  never,
  SealedTables
> = Effect.gen(function* () {
  const sealed = yield* SealedTables;
  const run = Runtime.runPromise(yield* Effect.runtime<never>());
  return {
    seal: (table, rows) => run(sealed.seal(table, rows)),
    open: (table, rows) => run(sealed.open(table, rows)),
    match: (table, scopeId, query, tags) =>
      run(sealed.match(table, scopeId, query, tags)),
    lookup: (table, column, scopeId, value) =>
      run(sealed.lookup(table, column, scopeId, value)),
  };
});
