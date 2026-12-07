import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LedgerEvent } from "../../schema/ledger-event";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import {
  effectiveEdge,
  liveAt,
  visibleEntityEndpoint,
} from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import { endpoint } from "../../work/store/bridges";

const PULL = /^github:[^/]+\/[^/]+\/pull\/(\d+)$/;

const MergedRow = Schema.Struct({ commit: Schema.String, pull: Schema.String });

export const shippedCommit = (event: LedgerEvent) =>
  event.refs.find((ref) => ref.from === event.id && ref.rel === "ships")?.to;

export const shippedPulls = (
  db: LedgerReader,
  scope: WorkScope,
  commits: readonly string[]
) =>
  commits.length === 0
    ? Effect.succeed(new Map<string, number>())
    : select(
        db,
        MergedRow,
        sql`select distinct g.from_ref as commit, ${endpoint("to_ref")} as pull
          from ledger.edges g
          where g.org_id = ${scope.orgId} and g.from_ref = any(${textArray(commits)})
            and g.rel = 'child_of' and g.tier = 'verified'
            and ${liveAt("g", scope.asOfSeq)} and ${effectiveEdge("g", scope.asOfSeq)}
            and ${visibleEntityEndpoint(scope, scope.asOfSeq, sql`g.to_ref`)}`
      ).pipe(
        Effect.map((rows) => {
          const pulls = Map.groupBy(
            rows.flatMap(({ commit, pull }) => {
              const number = PULL.exec(pull)?.[1];
              return number === undefined ? [] : [{ commit, number }];
            }),
            ({ commit }) => commit
          );
          return new Map(
            [...pulls].flatMap(([commit, merged]) =>
              merged.length === 1 && merged[0]
                ? [[commit, Number(merged[0].number)] as const]
                : []
            )
          );
        })
      );
