import type { LinkInput } from "../../../../src/links/link-input";
import { subjectKind } from "../../../../src/links/subject-kind";
import type { World } from "../../corpus";
import { mentionsOf } from "./cards";
import { snapshotOf } from "./shortlist";

export const casesOf = (world: World, focals: readonly LinkInput[]) => {
  const { inputs, truth } = world;
  const byOrg = Map.groupBy(inputs, ({ organizationId }) => organizationId);
  const byKey = new Map(
    world.set.events.map(({ input }, index) => [
      input.idempotencyKey,
      inputs[index]?.id,
    ])
  );
  const bySource = Map.groupBy(truth.links, ({ from }) => byKey.get(from));
  const categories = new Map(
    world.set.workItems.map(({ orgId, category }) => [orgId, category])
  );
  return focals.map((focal) => {
    const snapshot = snapshotOf(focal, byOrg.get(focal.organizationId) ?? []);
    const labels = bySource.get(focal.id) ?? [];
    const items = new Set(
      [
        ...truth.itemsOf(focal.subject),
        ...(truth.shared.get(focal.subject)?.items ?? []),
      ].filter((item) => truth.items.get(item)?.decoy === false)
    );
    const workOf = (target: string) => truth.itemsOf(target);
    return {
      snapshot,
      tier: categories.get(focal.organizationId)?.startsWith("regression")
        ? "regression"
        : "scenario",
      ids: mentionsOf(focal).length > 0 ? "id-bearing" : "id-free",
      source: subjectKind(focal.subject),
      targets: new Set(labels.map(({ to }) => to)),
      work: items,
      workOf,
    };
  });
};

export type DevCase = ReturnType<typeof casesOf>[number];

export const workTargets = (query: DevCase, targets: readonly string[]) =>
  new Set(targets.flatMap((target) => [...query.workOf(target)]));
