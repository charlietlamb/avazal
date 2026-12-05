import { type FixtureEvent, orgId } from "../../../fixtures/fixture-event";
import type { Corpus, CorpusItem, CorpusLink, CorpusRel } from "../../corpus";
import { scenarioEvents } from "./scenarios-events";

export type ScenarioSplit = "dev" | "test" | "holdout";

export const scenarioDraft = (
  split: ScenarioSplit,
  category: string,
  org: number,
  start: number
) => {
  const prefix = `scenario-${org}`;
  const organization = orgId(org);
  const events: FixtureEvent[] = [];
  const links: CorpusLink[] = [];
  const shared: Corpus["shared"][number][] = [];
  const workItems: CorpusItem[] = [];

  const work = (members: readonly FixtureEvent[], decoyKind?: string) => {
    const id = `${prefix}-work-${workItems.length + 1}`;
    events.push(...members);
    workItems.push({
      id,
      orgId: organization,
      category,
      split,
      decoy: decoyKind !== undefined,
      ...(decoyKind === undefined ? {} : { decoyKind }),
      events: members.map(({ input }) => input.idempotencyKey),
      subjects: [...new Set(members.map(({ input }) => input.subject))],
    });
    return id;
  };

  const link = (
    from: FixtureEvent,
    rel: CorpusRel,
    to: FixtureEvent,
    workItem: string,
    evidence: string
  ) =>
    links.push({
      from: from.input.idempotencyKey,
      to: to.input.subject,
      rel,
      workItem,
      evidence,
    });

  const touch = (
    event: FixtureEvent,
    kind: Corpus["shared"][number]["kind"],
    targets: readonly (readonly [FixtureEvent, string, string])[]
  ) => {
    events.push(event);
    shared.push({
      kind,
      orgId: organization,
      split,
      subject: event.input.subject,
      events: [event.input.idempotencyKey],
      items: [...new Set(targets.map(([, item]) => item))],
    });
    for (const [target, item, evidence] of targets) {
      link(event, "touches", target, item, evidence);
    }
  };

  return {
    ...scenarioEvents(org, prefix, start),
    work,
    link,
    touch,
    events,
    links,
    shared,
    workItems,
  };
};

export type Scenario = (draft: ReturnType<typeof scenarioDraft>) => void;
