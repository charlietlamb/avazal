import { describeDecoy } from "./decoy-describe";
import { assemble, type Built } from "./hard-built";
import { mergePull, openPull, pullSubject } from "./hard-github";
import { conceptOf, type Plan } from "./hard-plan";
import { choose, fill, sample } from "./hard-sample";
import { after, type Shape } from "./hard-shape";
import { otherRepo } from "./hard-world";
import { writerFor } from "./hard-writer";

export const prNumberDecoy = (plan: Plan, shape: Shape): Built => {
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
      ? [
          mergePull(write, {
            ...change,
            at: after(at, 600 + sample(n, 96, 3000)),
          }),
        ]
      : [];
  return assemble(
    describeDecoy(plan, "pr", "pr-number", { pr: pullSubject(pull) }),
    [opened, ...merged],
    []
  );
};
