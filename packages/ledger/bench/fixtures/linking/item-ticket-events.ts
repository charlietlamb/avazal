import { ticketBodyOf, ticketTitleOf } from "./hard-copy";
import { type Issue, writeIssue } from "./hard-linear";
import type { Plan } from "./hard-plan";
import { linearOf, vendorLinear } from "./hard-roster";
import { sample, upperFirst } from "./hard-sample";
import type { Shape } from "./hard-shape";
import { HOT_ORG } from "./hard-world";
import type { Writer } from "./hard-writer";

export const issueOf = (plan: Plan): Issue => ({
  key: plan.ticketKey,
  team: upperFirst(plan.world.areas[plan.area] as string),
  title: ticketTitleOf(plan),
  workspace: plan.world.owner,
});

export const ticketEvents = (
  plan: Plan,
  shape: Shape,
  write: Writer,
  issue: Issue
) => {
  const { times } = shape;
  const creator =
    plan.world.org === HOT_ORG && sample(plan.n, 49, 100) < 8
      ? vendorLinear
      : linearOf(plan.lead);
  const assignee = linearOf(plan.author);
  const base = { issue, creator, assignee };
  const update = (kind: string, at: number, state: string) =>
    writeIssue(write, kind, "linear.issue.updated", {
      ...base,
      at,
      state,
      actor: assignee,
    });
  return {
    created: writeIssue(write, "ticket-created", "linear.issue.created", {
      ...base,
      at: times.ticket,
      state: "Todo",
      actor: creator,
      text: ticketBodyOf(plan),
    }),
    review: shape.review
      ? update("ticket-review", times.review, "In Review")
      : undefined,
    done: shape.done ? update("ticket-done", times.done, "Done") : undefined,
  };
};
