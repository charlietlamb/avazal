import { PgClient } from "@effect/sql-pg/PgClient";
import { Effect } from "effect";
import {
  cloneIndexVariantFixture,
  sampleIndexVariants,
} from "./index-variant-fixture";
import { indexVariantQueries } from "./index-variant-queries";

interface IndexVariantQuery {
  readonly name: string;
  readonly params: readonly string[];
  readonly sql: string;
}

export const runIndexVariants = <A, E, R>(
  org: string,
  runCase: (query: IndexVariantQuery) => Effect.Effect<A, E, R>,
  options?: { readonly searchText?: string }
) =>
  Effect.gen(function* () {
    const sql = (yield* PgClient).withoutTransforms();

    return yield* sql.withTransaction(
      Effect.gen(function* () {
        yield* cloneIndexVariantFixture(sql);
        const sample = yield* sampleIndexVariants(
          sql,
          org,
          options?.searchText
        );
        const measurements = yield* Effect.forEach(
          indexVariantQueries(sample),
          (variant) =>
            Effect.gen(function* () {
              yield* sql.unsafe(
                `CREATE INDEX ledger_spike_variant ${variant.index}`
              );
              yield* Effect.forEach(
                variant.relations,
                (relation) => sql.unsafe(`ANALYZE ${relation}`),
                { discard: true }
              );

              const result = yield* runCase({
                name: variant.name,
                params: variant.params,
                sql: `${variant.baseSql} ${variant.order}`.trim(),
              });
              const [cardinality] = yield* sql.unsafe<{
                readonly matches: number;
              }>(
                `SELECT count(*)::int AS matches FROM (${variant.baseSql}) AS matched`,
                variant.params
              );
              const relations = yield* sql<{
                readonly heapBytes: number;
                readonly indexBytes: number;
                readonly relation: string;
                readonly totalBytes: number;
              }>`
              SELECT relation, pg_relation_size(relation::regclass)::float8 AS "heapBytes",
                pg_indexes_size(relation::regclass)::float8 AS "indexBytes",
                pg_total_relation_size(relation::regclass)::float8 AS "totalBytes"
              FROM unnest(${variant.relations}::text[]) AS relation
            `;
              const [index] = yield* sql<{
                readonly variantIndexBytes: number;
              }>`
              SELECT pg_relation_size('pg_temp.ledger_spike_variant')::float8 AS "variantIndexBytes"
            `;

              yield* sql`DROP INDEX pg_temp.ledger_spike_variant`;
              return {
                result,
                storage: {
                  name: variant.name,
                  matches: cardinality?.matches ?? 0,
                  relations,
                  variantIndexBytes: index?.variantIndexBytes ?? 0,
                },
              };
            })
        );

        return {
          sample,
          cases: measurements.map(({ result }) => result),
          storage: measurements.map(({ storage }) => storage),
        };
      })
    );
  }).pipe(Effect.withSpan("IndexVariants.run"));
