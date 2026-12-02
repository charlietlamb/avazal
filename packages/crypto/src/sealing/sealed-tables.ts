import type { SearchQuery } from "@avazal/schema/search/query";
import { type SQL, sql, type Table } from "drizzle-orm";
import { Context, Effect, Layer, Predicate, type Schema } from "effect";
import { lookupMatch, termsMatch } from "../blind/blind-sql";
import { KeyDestroyed } from "../errors";
import { Keyring } from "../keys/keyring";
import type { KeyScope } from "../scopes/scope";
import type { ScopeKeys } from "../scopes/scope-keys";
import { inSlices } from "./in-slices";
import { openRow, sealRow } from "./sealed-row";
import {
  type CellSchemas,
  type Columns,
  columnOf,
  type Row,
  type SealedTable,
} from "./sealed-table";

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
    rows: readonly R[],
    canOpen?: (row: R) => boolean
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

const makeSealedTables = Effect.gen(function* () {
  const keyring = yield* Keyring;

  const keysFor = (scopes: Iterable<KeyScope>) =>
    Effect.forEach(
      new Set(scopes),
      (scope) =>
        keyring.forScope(scope).pipe(
          Effect.map((keys): ScopeKeys | KeyDestroyed => keys),
          Effect.catchTag("KeyDestroyed", (destroyed) =>
            Effect.succeed(destroyed)
          ),
          Effect.map((keys) => [scope, keys] as const),
          Effect.orDie
        ),
      { concurrency: "unbounded" }
    ).pipe(Effect.map((entries) => new Map(entries)));

  const seal: SealedTablesShape["seal"] = (spec, rows) =>
    Effect.map(keysFor(rows.map(spec.scopeOf)), (loaded) =>
      rows.map((row) => {
        const keys = loaded.get(spec.scopeOf(row));
        if (keys === undefined || keys instanceof KeyDestroyed) {
          throw keys ?? new KeyDestroyed({ keyId: spec.scopeOf(row) });
        }
        return sealRow(spec, keys, row) as Sealed<
          typeof spec.table,
          typeof spec.cells,
          Columns<typeof spec.table>,
          typeof row
        >;
      })
    ).pipe(Effect.withSpan("SealedTables.seal"));

  const open: SealedTablesShape["open"] = (spec, rows, canOpen) => {
    const scoped = rows.map((row) => [row, spec.scopeOf(row)] as const);
    return keysFor(scoped.map(([, scope]) => scope)).pipe(
      Effect.flatMap((loaded) =>
        inSlices(scoped, (slice) =>
          slice.flatMap(([row, scope]) => {
            const keys = loaded.get(scope);
            if (
              keys === undefined ||
              keys instanceof KeyDestroyed ||
              canOpen?.(row) === false
            ) {
              return [];
            }
            try {
              return [
                openRow(spec, keys, row) as Opened<
                  typeof spec.cells,
                  typeof row
                >,
              ];
            } catch (error) {
              if (Predicate.isTagged(error, "KeyDestroyed")) {
                return [];
              }
              throw error;
            }
          })
        )
      ),
      Effect.withSpan("SealedTables.open")
    );
  };

  const withKeys = (
    scope: KeyScope,
    use: (keys: ScopeKeys) => SQL | undefined
  ) =>
    Effect.map(keysFor([scope]), (loaded) => {
      const keys = loaded.get(scope);
      return (
        (keys === undefined || keys instanceof KeyDestroyed
          ? undefined
          : use(keys)) ?? NOTHING
      );
    });

  return SealedTables.of({
    seal,
    open,
    match: (spec, scopeId, query, tags) =>
      withKeys(spec.scope[1](scopeId), (keys) =>
        termsMatch(keys, columnOf(spec.table, "searchTerms"), query, tags)
      ).pipe(Effect.withSpan("SealedTables.match")),
    lookup: (spec, column, scopeId, value) =>
      withKeys(spec.scope[1](scopeId), (keys) =>
        lookupMatch(keys, columnOf(spec.table, column), value)
      ).pipe(Effect.withSpan("SealedTables.lookup")),
  });
});

export const SealedTablesLive = Layer.effect(SealedTables, makeSealedTables);
