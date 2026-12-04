import { describeDecoy, nextQualifier } from "./decoy-describe";
import { assemble, type Built, link } from "./hard-built";
import { openPull, pullSubject, pullUrl } from "./hard-github";
import type { Plan } from "./hard-plan";
import { slackOf } from "./hard-roster";
import { choose, fill, sample } from "./hard-sample";
import { after, type Shape } from "./hard-shape";
import { postSlack, slackTs } from "./hard-slack";
import { AREAS, otherRepo } from "./hard-world";
import { writerFor } from "./hard-writer";

export const threadDecoy = (plan: Plan, shape: Shape): Built => {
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
    describeDecoy(plan, "thread", "thread-topic", {
      pr: pullSubject(pull),
      thread: root.input.subject,
    }),
    [opened, root, reply],
    [link(id, root, pullSubject(pull), "url")]
  );
};
