import { headRefOf, prBodyOf, prTitleOf, type Refs } from "./hard-copy";
import { mergePull, openPull } from "./hard-github";
import type { Plan } from "./hard-plan";
import { sample } from "./hard-sample";
import type { Shape } from "./hard-shape";
import type { Writer } from "./hard-writer";

export const pullEvents = (
  plan: Plan,
  shape: Shape,
  write: Writer,
  refs: Refs
) => {
  const title = prTitleOf(plan, shape);
  const headRef = headRefOf(plan, shape);
  const change = { title, pull: plan.pull };
  return {
    headRef,
    opened: openPull(write, {
      ...change,
      at: shape.times.pr,
      actor: plan.author.github,
      body: prBodyOf(plan, shape, refs),
      headRef,
    }),
    merged: shape.merged
      ? mergePull(write, {
          ...change,
          at: shape.times.merge,
          actor:
            sample(plan.n, 65, 2) === 0
              ? plan.reviewer.github
              : plan.author.github,
        })
      : undefined,
  };
};
