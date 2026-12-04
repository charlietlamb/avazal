import { describeDecoy, nextQualifier } from "./decoy-describe";
import { assemble, type Built } from "./hard-built";
import { type Issue, writeIssue } from "./hard-linear";
import type { Plan } from "./hard-plan";
import { linearOf } from "./hard-roster";
import { choose, fill, sample, upperFirst } from "./hard-sample";
import { after, type Shape } from "./hard-shape";
import { AREAS } from "./hard-world";
import { writerFor } from "./hard-writer";

export const ticketDecoy = (plan: Plan, shape: Shape): Built => {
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
  const started =
    sample(n, 89, 2) === 0
      ? [
          writeIssue(write, "ticket-started", "linear.issue.updated", {
            ...base,
            at: after(at, 600 + sample(n, 99, 2000)),
            state: "In Progress",
          }),
        ]
      : [];
  return assemble(
    describeDecoy(plan, "ticket", "ticket-wording", {
      ticket: created.input.subject,
    }),
    [created, ...started],
    []
  );
};
