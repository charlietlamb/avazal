import { say, tech } from "./bank";
import { MINUTE } from "./clock";
import { commitEvent } from "./providers";
import type { Ctx, PrFacts } from "./types";

export const addCommits = (
  { org, draft, concept }: Ctx,
  pr: PrFacts,
  title: string
) => {
  const { rng, templates } = org;
  const commit = (
    message: string,
    sha: string,
    branch: string,
    t: number,
    evidence: string
  ) =>
    draft.link(
      draft.push(
        commitEvent(org, {
          branch,
          message,
          sha,
          t,
          repo: pr.repo,
          by: rng.chance(0.85) ? pr.author : rng.pick(org.people),
        })
      ),
      pr.subject,
      "implements",
      evidence
    );
  const count = rng.range(1, 4);
  for (let index = 0; index < count; index++) {
    const numbered = rng.chance(0.12);
    const message = say(templates, rng, "commit", { tech2: tech(concept, 1) });
    commit(
      numbered ? `${message} (#${pr.number})` : message,
      rng.hex(40),
      pr.branch,
      index === 0
        ? pr.openedAt - rng.range(10, 180) * MINUTE
        : rng.range(pr.openedAt, pr.mergedAt - 1),
      numbered ? "pr-number" : "branch"
    );
  }
  if (rng.chance(0.5)) {
    commit(
      `${title} (#${pr.number})`,
      pr.sha,
      "main",
      pr.mergedAt + MINUTE,
      "sha"
    );
  }
};
