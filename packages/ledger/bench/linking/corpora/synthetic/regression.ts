import type { FixtureEvent } from "../../../fixtures/fixture-event";
import type { Corpus, CorpusItem, CorpusRel } from "../../corpus";
import { regressionCases } from "./regression-cases";
import { regressionEvents } from "./regression-events";

type RegressionSplit = keyof typeof regressionCases;

const reportDelays = [1, 8, 28, 72] as const;
const layout = {
  dev: { number: 5100, month: 3 },
  test: { number: 6100, month: 5 },
  holdout: { number: 6600, month: 7 },
} as const satisfies Record<RegressionSplit, object>;

const group = (split: RegressionSplit, index: number) => {
  const copy = regressionCases[split][index];
  if (!copy) {
    throw new Error(`Missing regression fixture ${split}:${index}`);
  }
  const number = layout[split].number + index;
  const clock = Date.UTC(2026, layout[split].month, 16, index);
  const fixture = regressionEvents(number, copy.area, clock);
  const alternative = fixture.pull(1, copy.alternative, 96);
  const companion = fixture.pull(2, copy.companion, -3);
  const abandoned = fixture.pull(3, copy.change, -2, "closed");
  const primary = fixture.pull(4, copy.change, -1);
  const ticket = fixture.ticket(1, copy.ticket);
  const unrelatedTicket = fixture.ticket(2, copy.unrelatedTicket);
  const delay = reportDelays[index] ?? 1;
  const thread = fixture.slack("discussion", delay, copy.slack[0]);
  const reply = fixture.slack(
    "discussion",
    delay + 1,
    copy.slack[1],
    String(thread.input.data?.ts)
  );
  const negative = fixture.slack("negative", delay + 2, copy.negative);
  const deploy = fixture.deploy(
    copy.change,
    4,
    split === "holdout" ? "Holdout release rollout" : undefined
  );
  const followUp = fixture.pull(
    5,
    copy.followUp,
    delay + 48,
    "merged",
    delay + 24,
    `Follow-up to https://github.com/${primary[0].input.subject.slice("github:".length)}`
  );
  const item = (
    id: string,
    events: readonly FixtureEvent[],
    decoyKind?: string
  ): CorpusItem => ({
    id: `${number}-${id}`,
    orgId: thread.orgId,
    split,
    category: copy.area,
    events: events.map(({ input }) => input.idempotencyKey),
    subjects: [...new Set(events.map(({ input }) => input.subject))],
    decoy: decoyKind !== undefined,
    ...(decoyKind ? { decoyKind } : {}),
  });
  const work = item("primary", [
    ticket,
    ...primary,
    ...companion,
    ...followUp,
    thread,
    reply,
  ]);
  const adjacent = item(
    "alternative",
    [...alternative, unrelatedTicket],
    "same-area"
  );
  const link = (
    from: FixtureEvent,
    rel: CorpusRel,
    to: FixtureEvent,
    evidence: string,
    workItem = work.id
  ) => ({
    from: from.input.idempotencyKey,
    to: to.input.subject,
    rel,
    evidence,
    workItem,
  });
  return {
    events: [
      ...alternative,
      ...companion,
      ...abandoned,
      ...followUp,
      ...primary,
      ticket,
      unrelatedTicket,
      thread,
      reply,
      negative,
      deploy,
    ],
    links: [
      link(thread, "discusses", primary[0], "paraphrase"),
      link(thread, "discusses", ticket, "paraphrase"),
      link(primary[0], "implements", ticket, "paraphrase"),
      link(companion[0], "implements", ticket, "paraphrase"),
      link(
        alternative[0],
        "implements",
        unrelatedTicket,
        "paraphrase",
        adjacent.id
      ),
      link(followUp[0], "refs", primary[0], "url"),
      link(deploy, "touches", primary[0], "manifest"),
    ],
    exposure: [thread.input.subject, deploy.input.occurredAt] as const,
    people:
      index % 2 === 0
        ? [
            {
              actorKeys: [fixture.author, fixture.slackActor],
              displayName: "Maintainer",
              orgId: thread.orgId,
              personId: `per_regression_${number}`,
              verifiedEmails: [],
            },
          ]
        : [],
    workItems: [
      work,
      adjacent,
      item("abandoned", abandoned, "closed-unmerged"),
      item("negative", [negative], "off-topic-thread"),
    ],
    shared: [
      {
        events: [deploy.input.idempotencyKey],
        items: [work.id],
        kind: "deploy" as const,
        orgId: deploy.orgId,
        split,
        subject: deploy.input.subject,
      },
    ],
  };
};

export const makeRegressionCorpus = (
  split: RegressionSplit
): Corpus & { readonly exposedAt: ReadonlyMap<string, string> } => {
  const groups = regressionCases[split].map((_, index) => group(split, index));
  return {
    name: `regression-${split}`,
    exposedAt: new Map(groups.map(({ exposure }) => exposure)),
    actors: [],
    events: groups
      .flatMap(({ events }) => events)
      .sort(
        (a, b) =>
          a.input.occurredAt.localeCompare(b.input.occurredAt) ||
          a.input.idempotencyKey.localeCompare(b.input.idempotencyKey)
      ),
    links: groups.flatMap(({ links }) => links),
    people: groups.flatMap(({ people }) => people),
    shared: groups.flatMap(({ shared }) => shared),
    workItems: groups.flatMap(({ workItems }) => workItems),
  };
};
