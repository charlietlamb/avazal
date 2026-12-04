import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { deployType, matchDeploy } from "../src/postgres/match";
import type { ChainResult } from "../src/read";
import type { FixtureChain } from "./fixtures/fixture-chain";

export const score = (
  sql: PgClient.PgClient,
  data: readonly FixtureChain[],
  query: (
    org: string,
    ref: string
  ) => Effect.Effect<typeof ChainResult.Type | undefined, unknown>
) =>
  Effect.gen(function* () {
    const nodes = { truePositive: 0, falsePositive: 0, falseNegative: 0 };
    const edges = { found: 0, expected: 0 };
    const triggers = {
      truePositive: 0,
      trueNegative: 0,
      falsePositive: 0,
      falseNegative: 0,
      correctTokenCost: 0,
    };
    for (const spec of data) {
      const chain = yield* query(spec.orgId, spec.deploySubject);
      const expected = new Set(
        spec.events.map(({ idempotencyKey }) => idempotencyKey)
      );
      const actual = new Map(chain?.items.map((e) => [e.dedupeKey, e]));
      for (const key of actual.keys()) {
        if (expected.has(key)) {
          nodes.truePositive += 1;
        } else {
          nodes.falsePositive += 1;
        }
      }
      nodes.falseNegative += [...expected].filter(
        (key) => !actual.has(key)
      ).length;
      for (const link of [...spec.paths.provenance, ...spec.paths.commit]) {
        edges.expected += 1;
        if (
          chain?.refs.some(
            (r) =>
              r.from === actual.get(link.from.idempotencyKey)?.id &&
              r.to === actual.get(link.to.idempotencyKey)?.id &&
              r.rel === link.rel &&
              r.basis === link.basis
          )
        ) {
          edges.found += 1;
        }
      }
      const deploy = chain?.items.find(({ type }) => type === deployType);
      const matches = deploy ? yield* matchDeploy(sql, spec.orgId, deploy) : [];
      if (matches.length) {
        if (spec.matchesP0Trigger) {
          triggers.truePositive += 1;
          if (
            matches.length === 1 &&
            matches[0].tokenCostUsd === spec.tokenCostUsd
          ) {
            triggers.correctTokenCost += 1;
          }
        } else {
          triggers.falsePositive += 1;
        }
      } else if (spec.matchesP0Trigger) {
        triggers.falseNegative += 1;
      } else {
        triggers.trueNegative += 1;
      }
    }
    return {
      nodes,
      edges,
      triggers,
      precision:
        nodes.truePositive / (nodes.truePositive + nodes.falsePositive),
      recall: nodes.truePositive / (nodes.truePositive + nodes.falseNegative),
    };
  });
