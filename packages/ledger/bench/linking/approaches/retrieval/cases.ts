import type { LinkInput } from "../../../../src/links/link-input";
import { subjectKind } from "../../../../src/links/subject-kind";
import { edgeKey } from "../../truth";
import { pairedSuite } from "../../paired-suite";
import { mentionsOf } from "./cards";
import { snapshotOf } from "./shortlist";

export const devCases = () => {
  const { messages, world } = pairedSuite("dev");
  const { inputs, truth } = world;
  const messagesById = new Set(messages.map(({ id }) => id));
  const byOrg = Map.groupBy(inputs, ({ organizationId }) => organizationId);
  const byKey = new Map(
    world.set.events.map(({ input }, index) => [input.idempotencyKey, inputs[index]?.id])
  );
  const bySource = Map.groupBy(truth.links, ({ from }) => byKey.get(from));
  const categories = new Map(
    world.set.workItems.map(({ orgId, category }) => [orgId, category])
  );
  return inputs
    .filter((focal) => {
      const kind = subjectKind(focal.subject);
      return (
        messagesById.has(focal.id) ||
        kind === "deploy" ||
        (kind === "pr" && focal.type.endsWith(".opened")) ||
        kind === "session"
      );
    })
    .map((focal) => {
      const snapshot = snapshotOf(focal, byOrg.get(focal.organizationId) ?? []);
      const labels = bySource.get(focal.id) ?? [];
      const items = new Set([
        ...truth.itemsOf(focal.subject),
        ...(truth.shared.get(focal.subject)?.items ?? []),
      ].filter((item) => truth.items.get(item)?.decoy === false));
      const workOf = (target: string) => truth.itemsOf(target);
      return {
        snapshot,
        tier: categories.get(focal.organizationId)?.startsWith("regression")
          ? "regression"
          : "scenario",
        ids: mentionsOf(focal).length > 0 ? "id-bearing" : "id-free",
        source: subjectKind(focal.subject),
        exact: new Set(labels.map(({ rel, to }) => edgeKey(focal.subject, rel, to))),
        targets: new Set(labels.map(({ to }) => to)),
        work: items,
        workOf,
      };
    });
};

export type DevCase = ReturnType<typeof devCases>[number];

export const workTargets = (query: DevCase, targets: readonly string[]) =>
  new Set(targets.flatMap((target) => [...query.workOf(target)]));
