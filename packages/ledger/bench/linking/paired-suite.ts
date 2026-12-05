import { threadRootOf } from "../../src/links/structural";
import { devGold } from "./corpora/synthetic/dev-adjudication";
import { makeRegressionCorpus } from "./corpora/synthetic/regression";
import { makeScenarioCorpus } from "./corpora/synthetic/scenarios";
import type { ScenarioSplit } from "./corpora/synthetic/scenarios-draft";
import { type Corpus, type CorpusItem, worldOf } from "./corpus";
import { isSlack } from "./paired-context";
import { edgeKey } from "./truth";

export const soleWorkItem = (
  workItems: readonly CorpusItem[],
  subject: string
) => {
  const owners = workItems.filter(({ subjects }) => subjects.includes(subject));
  const [owner] = owners;
  if (!owner || owners.length > 1) {
    throw new Error(
      `Promoted gold target ${subject} must belong to exactly one work item; found ${owners.length}: ${owners.map(({ id }) => id).join(", ")}`
    );
  }
  return owner;
};

export const devEventKey = (events: Corpus["events"], subject: string) => {
  const event = events.find(({ input }) => input.subject === subject);
  if (!event) {
    throw new Error(`Promoted gold source ${subject} is not a dev event`);
  }
  return event.input.idempotencyKey;
};

export const pairedSuite = (split: Exclude<ScenarioSplit, "holdout">) =>
  pairedWorld(split, makeScenarioCorpus(split));

export const pairedWorld = (split: ScenarioSplit, scenarios: Corpus) => {
  const regression = makeRegressionCorpus(split);
  const regressionOrgs = new Set(regression.events.map(({ orgId }) => orgId));
  const delayByOrg = new Map(
    regression.events.flatMap(({ input, orgId }) => {
      const exposure = regression.exposedAt.get(input.subject);
      return exposure
        ? [
            [
              orgId,
              (Date.parse(input.occurredAt) - Date.parse(exposure)) / 3_600_000,
            ] as const,
          ]
        : [];
    })
  );
  const dev = split === "dev";
  const promoted = dev
    ? devGold.promoted.map(({ from, to, rel, reason }) => ({
        from: devEventKey([...regression.events, ...scenarios.events], from),
        to,
        rel,
        evidence: reason,
        workItem: soleWorkItem(
          [...regression.workItems, ...scenarios.workItems],
          to
        ).id,
      }))
    : [];
  const world = worldOf({
    ...scenarios,
    events: [...regression.events, ...scenarios.events],
    links: [...regression.links, ...scenarios.links, ...promoted],
    shared: [...regression.shared, ...scenarios.shared],
    people: [...regression.people, ...scenarios.people],
    workItems: [
      ...regression.workItems.map((item) => ({
        ...item,
        category: `regression +${delayByOrg.get(item.orgId)}h`,
      })),
      ...scenarios.workItems,
    ],
  });
  const messages = world.inputs.filter(
    (input) =>
      isSlack(input) &&
      input.data?.benchContextOnly !== true &&
      (!regressionOrgs.has(input.organizationId) ||
        threadRootOf(input) === input.subject)
  );
  const links = world.truth.links
    .filter(
      ({ fromSubject, cls, to }) =>
        (!dev || devGold.keeps(fromSubject, to)) &&
        !(
          regressionOrgs.has(
            world.inputs.find(({ subject }) => subject === fromSubject)
              ?.organizationId ?? ""
          ) &&
          cls === "pr→pr" &&
          !(dev && devGold.requires(fromSubject, to))
        )
    )
    .map((link) => (dev ? devGold.reattribute(link) : link))
    .map((link) => ({ ...link, source: link.fromSubject }));
  const edges = new Set(
    links.map(({ source, rel, to }) => edgeKey(source, rel, to))
  );
  return {
    messages,
    world: {
      ...world,
      truth: {
        ...world.truth,
        links,
        edge: (source: string, rel: string, target: string) =>
          edges.has(edgeKey(source, rel, target)),
        ...(dev
          ? { neutral: devGold.neutral, workOnly: devGold.workOnly }
          : {}),
      },
    },
  };
};
