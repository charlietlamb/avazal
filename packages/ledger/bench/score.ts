import { Effect } from "effect";
import type { ChainResult } from "../src/read";
import { EventStore, Viewer } from "../src/store";
import { deployType } from "../src/trigger";
import type { makeFixtures } from "./fixtures";

type Truth = ReturnType<typeof makeFixtures>["chains"][number];

const counts = () => ({ truePositive: 0, falsePositive: 0, falseNegative: 0 });

const compare = (
  tally: ReturnType<typeof counts>,
  expected: ReadonlySet<string>,
  actual: ReadonlySet<string>
) => {
  for (const key of actual) {
    if (expected.has(key)) {
      tally.truePositive += 1;
    } else {
      tally.falsePositive += 1;
    }
  }
  for (const key of expected) {
    if (!actual.has(key)) {
      tally.falseNegative += 1;
    }
  }
};

const quality = (tally: ReturnType<typeof counts>) => {
  const { truePositive, falsePositive, falseNegative } = tally;
  return {
    ...tally,
    precision: truePositive / (truePositive + falsePositive),
    recall: truePositive / (truePositive + falseNegative),
  };
};

const edgeKey = (from: string, to: string, rel: string, basis?: string) =>
  JSON.stringify([from, to, rel, basis]);

export const score = (
  data: readonly Truth[],
  query: (
    org: string,
    ref: string
  ) => Effect.Effect<typeof ChainResult.Type | undefined, unknown>
) =>
  Effect.gen(function* () {
    const store = yield* EventStore;
    const nodes = counts();
    const edges = counts();
    const triggers = { ...counts(), trueNegative: 0, correctTokenCost: 0 };
    let truncated = 0;
    let nominatedEdges = 0;
    let foundNominatedEdges = 0;
    for (const spec of data) {
      const chain = yield* query(spec.orgId, spec.deploySubject);
      const actual = new Map(chain?.items.map((e) => [e.id, e.dedupeKey]));
      const links = new Set(
        chain?.refs.map((r) =>
          edgeKey(
            actual.get(r.from) ?? r.from,
            actual.get(r.to) ?? r.to,
            r.rel,
            r.basis
          )
        )
      );
      compare(
        nodes,
        new Set(spec.events.map((e) => e.idempotencyKey)),
        new Set(actual.values())
      );
      compare(
        edges,
        new Set(
          spec.edges.map((e) =>
            edgeKey(e.from.idempotencyKey, e.to.idempotencyKey, e.rel, e.basis)
          )
        ),
        links
      );
      const nominated = [...spec.paths.provenance, ...spec.paths.commit];
      nominatedEdges += nominated.length;
      foundNominatedEdges += nominated.filter((e) =>
        links.has(
          edgeKey(e.from.idempotencyKey, e.to.idempotencyKey, e.rel, e.basis)
        )
      ).length;
      truncated += Number(chain?.truncated ?? false);
      const deploy = chain?.items.find(
        (e) => e.type === deployType && e.subject === spec.deploySubject
      );
      const matches = deploy
        ? yield* store
            .matchDeploy(deploy)
            .pipe(Effect.provideService(Viewer, { orgId: spec.orgId }))
        : [];
      const match = matches.length > 0;
      triggers.truePositive += Number(match && spec.matchesP0Trigger);
      triggers.trueNegative += Number(!(match || spec.matchesP0Trigger));
      triggers.falsePositive += Number(match && !spec.matchesP0Trigger);
      triggers.falseNegative += Number(!match && spec.matchesP0Trigger);
      triggers.correctTokenCost += Number(
        spec.matchesP0Trigger &&
          matches.length === 1 &&
          matches[0].tokenCostUsd === spec.tokenCostUsd
      );
    }
    return {
      nodes: quality(nodes),
      edges: quality(edges),
      triggers: { ...triggers, ...quality(triggers) },
      nominatedEdges,
      foundNominatedEdges,
      truncated,
    };
  });
