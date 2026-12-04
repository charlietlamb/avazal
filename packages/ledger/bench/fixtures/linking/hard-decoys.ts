import { orgId } from "../fixture-event";
import { assemble, type Built, link } from "./hard-built";
import { mergePull, openPull, pullSubject, pullUrl } from "./hard-github";
import type { ItemEvents } from "./hard-item-events";
import { type Issue, writeIssue } from "./hard-linear";
import { conceptOf, type Plan } from "./hard-plan";
import { linearOf, slackOf } from "./hard-roster";
import { choose, fill, sample, upperFirst } from "./hard-sample";
import { after, type Shape } from "./hard-shape";
import type { DecoyKind, HardWorkItem } from "./hard-set";
import { postSlack, slackTs } from "./hard-slack";
import { AREAS, otherRepo } from "./hard-world";
import { writerFor } from "./hard-writer";

const describe = (
  plan: Plan,
  suffix: string,
  decoyKind: DecoyKind,
  anchors: HardWorkItem["anchors"]
): Omit<HardWorkItem, "events" | "subjects"> => ({
  id: `${plan.id}-decoy-${suffix}`,
  orgId: orgId(plan.world.org),
  split: plan.split,
  category: plan.category,
  decoy: true,
  lookalikeOf: plan.id,
  decoyKind,
  anchors,
});

const nextQualifier = ({ book, qualifier }: Plan) =>
  book.qualifiers[
    (book.qualifiers.indexOf(qualifier) + 1) % book.qualifiers.length
  ] as Plan["qualifier"];

const prNumberDecoy = (plan: Plan, shape: Shape): Built => {
  const { n, book, reviewer } = plan;
  const write = writerFor(plan.world.org, `${plan.id}-decoy-pr`);
  const concept = conceptOf(book, plan.conceptIndex + 1);
  const pull = {
    repo: otherRepo(plan.world, plan.pull.repo),
    number: plan.pull.number,
  };
  const title = `${concept.pr} ${plan.qualifier.pr}`;
  const at = after(shape.times.pr, sample(n, 92, 4320) - 2160);
  const change = { title, pull, actor: reviewer.github };
  const opened = openPull(write, {
    ...change,
    at,
    body: fill(choose(book.prBodyPlain, n, 93), { pr: title }),
    headRef: fill(choose(book.branchPlain, n, 94), {
      user: reviewer.user,
      slug: concept.slug,
    }),
  });
  const merged =
    sample(n, 95, 100) < 60
      ? mergePull(write, {
          ...change,
          at: after(at, 600 + sample(n, 96, 3000)),
        })
      : undefined;
  return assemble(
    describe(plan, "pr", "pr-number", { pr: pullSubject(pull) }),
    [opened, ...(merged ? [merged] : [])],
    []
  );
};

const ticketDecoy = (plan: Plan, shape: Shape): Built => {
  const { n, book, world, reviewer } = plan;
  const write = writerFor(world.org, `${plan.id}-decoy-ticket`);
  const area = (plan.area + 1) % AREAS;
  const issue: Issue = {
    key: `${world.teams[area]}-${41 + 4 * n}`,
    team: upperFirst(world.areas[area] as string),
    title: `${plan.concept.ticket} ${nextQualifier(plan).ticket}`,
    workspace: world.owner,
  };
  const person = linearOf(reviewer);
  const base = { issue, creator: person, assignee: person, actor: person };
  const at = after(shape.times.ticket, sample(n, 97, 2880) - 1440);
  const created = writeIssue(write, "ticket-created", "linear.issue.created", {
    ...base,
    at,
    state: "Todo",
    text: fill(choose(book.ticketBodies, n, 98), { title: issue.title }),
  });
  const started = writeIssue(write, "ticket-started", "linear.issue.updated", {
    ...base,
    at: after(at, 600 + sample(n, 99, 2000)),
    state: "In Progress",
  });
  return assemble(
    describe(plan, "ticket", "ticket-wording", {
      ticket: created.input.subject,
    }),
    [created, ...(sample(n, 89, 2) === 0 ? [started] : [])],
    []
  );
};

const threadDecoy = (plan: Plan, shape: Shape): Built => {
  const { n, book, world, concept, lead, reviewer } = plan;
  const id = `${plan.id}-decoy-thread`;
  const write = writerFor(world.org, id);
  const pull = {
    repo: otherRepo(world, plan.pull.repo),
    number: plan.pull.number + 2,
  };
  const title = `${concept.pr} ${nextQualifier(plan).pr}`;
  const prAt = after(shape.times.pr, sample(n, 100, 3600) - 1800);
  const opened = openPull(write, {
    title,
    pull,
    at: prAt,
    actor: lead.github,
    body: fill(choose(book.prBodyPlain, n, 101), { pr: title }),
    headRef: fill(choose(book.branchPlain, n, 102), {
      user: lead.user,
      slug: concept.slug,
    }),
  });
  const place = { team: world.slackTeam, channel: world.channels[AREAS] };
  const rootAt = after(prAt, 15 + sample(n, 103, 120));
  const rootSeq = n * 32 + 16;
  const root = postSlack(write, place, {
    kind: "thread-root",
    at: rootAt,
    seq: rootSeq,
    author: slackOf(lead),
    text: fill(choose(book.rootUrl, n, 104), {
      url: pullUrl(pull),
      ask: concept.ask,
    }),
  });
  const reply = postSlack(write, place, {
    kind: "thread-reply-0",
    at: after(rootAt, 20 + sample(n, 105, 200)),
    seq: rootSeq + 1,
    rootTs: slackTs(rootAt, rootSeq),
    author: slackOf(reviewer),
    text: fill(choose(book.asks, n, 106), { ask: concept.ask }),
  });
  return assemble(
    describe(plan, "thread", "thread-topic", {
      pr: pullSubject(pull),
      thread: root.input.subject,
    }),
    [opened, root, reply],
    [link(id, root, pullSubject(pull), "url")]
  );
};

const hedgeDecoy = (plan: Plan, shape: Shape, parts: ItemEvents): Built => {
  const { n, book, world, lead, reviewer } = plan;
  const write = writerFor(world.org, `${plan.id}-decoy-hedge`);
  const pool =
    plan.category === "explicit-url" ? book.hedgeUrl : book.hedgeKey;
  const hedge = fill(choose(pool, n, 107), {
    url: parts.refs.prUrl,
    key: plan.ticketKey,
  });
  const other = conceptOf(book, plan.conceptIndex + 2);
  const place = { team: world.slackTeam, channel: plan.channel };
  const rootAt = after(shape.times.root, 30 + sample(n, 109, 1400));
  const rootSeq = n * 32 + 16;
  const root = postSlack(write, place, {
    kind: "thread-root",
    at: rootAt,
    seq: rootSeq,
    author: slackOf(lead),
    text: fill(choose(book.hedgeFrames, n, 108), { other: other.ask, hedge }),
  });
  const reply = postSlack(write, place, {
    kind: "thread-reply-0",
    at: after(rootAt, 10 + sample(n, 110, 120)),
    seq: rootSeq + 1,
    rootTs: slackTs(rootAt, rootSeq),
    author: slackOf(reviewer),
    text: choose(book.acks, n, 111),
  });
  return assemble(
    describe(plan, "hedge", "hedged-mention", {
      thread: root.input.subject,
    }),
    [root, reply],
    []
  );
};

export const decoysFor = (
  plan: Plan,
  shape: Shape,
  parts: ItemEvents
): Built[] => {
  const { category, n } = plan;
  const wanted: readonly (readonly [boolean, () => Built])[] = [
    [category === "caption-pr", () => prNumberDecoy(plan, shape)],
    [category === "paraphrase-ticket", () => ticketDecoy(plan, shape)],
    [
      category === "no-evidence" ||
        (category === "long-thread" && sample(n, 90, 100) < 25),
      () => threadDecoy(plan, shape),
    ],
    [
      (category === "explicit-url" || category === "closing-key") &&
        sample(n, 91, 100) < 30,
      () => hedgeDecoy(plan, shape, parts),
    ],
  ];
  return wanted.filter(([include]) => include).map(([, build]) => build());
};
